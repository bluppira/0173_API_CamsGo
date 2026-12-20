/*
 * File    : postController.js
 * Fungsi  : Logika fitur Post (CRUDS) sesuai SRS REQ-POST-1 s/d 5 dan 7.
 * Isi     : list()   -> Read + Search feed (kata kunci, hashtag, nama penulis)
 *           detail() -> Read satu post
 *           create() -> Create post + simpan hashtag
 *           update() -> Update post (hanya pemilik)
 *           remove() -> Delete post (pemilik atau admin)
 *           toggleLike() -> suka / batal suka
 */
const pool = require('../config/db');
const { countWords, MAX_POST_WORDS } = require('../utils/validators');

// Query dasar post beserta penulis, jumlah like, jumlah komentar, status like, dan hashtag
const POST_SELECT = `
  SELECT p.id, p.content, p.image_url, p.created_at, p.updated_at,
         u.id AS user_id, u.full_name AS author, u.nickname, u.role,
         (SELECT COUNT(*)::int FROM post_likes l WHERE l.post_id = p.id) AS likes,
         (SELECT COUNT(*)::int FROM comments c WHERE c.post_id = p.id) AS comments,
         EXISTS (SELECT 1 FROM post_likes l WHERE l.post_id = p.id AND l.user_id = $1) AS liked,
         COALESCE((SELECT array_agg(h.tag ORDER BY h.tag)
                   FROM post_hashtags ph JOIN hashtags h ON h.id = ph.hashtag_id
                   WHERE ph.post_id = p.id), '{}') AS hashtags
  FROM posts p
  JOIN users u ON u.id = p.user_id`;

// Validasi isi post: wajib ada isi dan maksimal 500 kata
function contentError(content) {
  const words = countWords(content);
  if (words === 0) return 'Post tidak boleh kosong';
  if (words > MAX_POST_WORDS) return `Post maksimal ${MAX_POST_WORDS} kata`;
  return null;
}

// Ambil hashtag dari teks: "#Kuliah #mobile" -> ['kuliah', 'mobile']
function extractTags(content) {
  const found = content.match(/#([A-Za-z0-9_]{1,50})/g) || [];
  return [...new Set(found.map((t) => t.slice(1).toLowerCase()))];
}

// Simpan ulang hashtag sebuah post (hapus yang lama, tambah yang baru)
async function saveTags(client, postId, content) {
  await client.query('DELETE FROM post_hashtags WHERE post_id = $1', [postId]);
  for (const tag of extractTags(content)) {
    const h = await client.query(
      `INSERT INTO hashtags (tag) VALUES ($1)
       ON CONFLICT (tag) DO UPDATE SET tag = EXCLUDED.tag
       RETURNING id`,
      [tag]
    );
    await client.query(
      'INSERT INTO post_hashtags (post_id, hashtag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [postId, h.rows[0].id]
    );
  }
}

// Ambil satu post lengkap (dipakai setelah create/update)
async function findPost(postId, viewerId) {
  const r = await pool.query(`${POST_SELECT} WHERE p.id = $2`, [viewerId, postId]);
  return r.rows[0];
}

// ===== READ + SEARCH: GET /posts?q=kata&mine=1 =====
exports.list = async (req, res) => {
  try {
    // "#mobile" dan "mobile" diperlakukan sama
    const q = (req.query.q || '').trim().replace(/^#/, '') || null;
    const mine = req.query.mine === '1' ? req.user.id : null;

    const r = await pool.query(
      `${POST_SELECT}
       WHERE ($2::text IS NULL
              OR p.content ILIKE '%' || $2 || '%'
              OR u.full_name ILIKE '%' || $2 || '%'
              OR EXISTS (SELECT 1 FROM post_hashtags ph JOIN hashtags h ON h.id = ph.hashtag_id
                         WHERE ph.post_id = p.id AND h.tag ILIKE $2 || '%'))
         AND ($3::int IS NULL OR p.user_id = $3)
       ORDER BY p.created_at DESC
       LIMIT 50`,
      [req.user.id, q, mine]
    );
    res.json(r.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== READ satu post: GET /posts/:id =====
exports.detail = async (req, res) => {
  try {
    const post = await findPost(req.params.id, req.user.id);
    if (!post) return res.status(404).json({ error: 'Post tidak ditemukan' });
    res.json(post);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== CREATE: POST /posts { content, image_url? } =====
exports.create = async (req, res) => {
  const content = (req.body.content || '').trim();
  const err = contentError(content);
  if (err) return res.status(400).json({ error: err });

  const client = await pool.connect();
  try {
    await client.query('BEGIN'); // post dan hashtag disimpan bersamaan
    const r = await client.query(
      'INSERT INTO posts (user_id, content, image_url) VALUES ($1, $2, $3) RETURNING id',
      [req.user.id, content, req.body.image_url || null]
    );
    await saveTags(client, r.rows[0].id, content);
    await client.query('COMMIT');
    res.status(201).json(await findPost(r.rows[0].id, req.user.id));
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: e.message });
  } finally {
    client.release();
  }
};

// ===== UPDATE: PUT /posts/:id { content } (hanya pemilik) =====
exports.update = async (req, res) => {
  const content = (req.body.content || '').trim();
  const err = contentError(content);
  if (err) return res.status(400).json({ error: err });

  const client = await pool.connect();
  try {
    const own = await client.query('SELECT user_id FROM posts WHERE id = $1', [req.params.id]);
    if (own.rows.length === 0) return res.status(404).json({ error: 'Post tidak ditemukan' });
    if (own.rows[0].user_id !== req.user.id)
      return res.status(403).json({ error: 'Hanya pemilik yang dapat mengubah post ini' });

    await client.query('BEGIN');
    await client.query(
      'UPDATE posts SET content = $1, updated_at = NOW() WHERE id = $2',
      [content, req.params.id]
    );
    await saveTags(client, req.params.id, content);
    await client.query('COMMIT');
    res.json(await findPost(req.params.id, req.user.id));
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: e.message });
  } finally {
    client.release();
  }
};

// ===== DELETE: DELETE /posts/:id (pemilik atau admin) =====
exports.remove = async (req, res) => {
  try {
    const own = await pool.query('SELECT user_id FROM posts WHERE id = $1', [req.params.id]);
    if (own.rows.length === 0) return res.status(404).json({ error: 'Post tidak ditemukan' });

    const isOwner = own.rows[0].user_id === req.user.id;
    const isAdmin = req.user.role === 'ADMIN';
    if (!isOwner && !isAdmin)
      return res.status(403).json({ error: 'Kamu tidak berhak menghapus post ini' });

    // Komentar, like, dan hashtag ikut terhapus (ON DELETE CASCADE)
    await pool.query('DELETE FROM posts WHERE id = $1', [req.params.id]);
    res.json({ message: 'Post dihapus' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== LIKE: POST /posts/:id/like (suka jika belum, batal jika sudah) =====
exports.toggleLike = async (req, res) => {
  try {
    const del = await pool.query(
      'DELETE FROM post_likes WHERE post_id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (del.rowCount === 0) {
      await pool.query(
        'INSERT INTO post_likes (post_id, user_id) VALUES ($1, $2)',
        [req.params.id, req.user.id]
      );
    }
    res.json(await findPost(req.params.id, req.user.id));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};