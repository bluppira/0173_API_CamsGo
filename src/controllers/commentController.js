/*
 * File    : commentController.js
 * Fungsi  : Logika fitur Komentar (CRUDS) sesuai SRS REQ-POST-6.
 * Isi     : list()   -> Read + Search komentar pada satu post
 *           create() -> Create komentar, lalu notifikasi untuk pemilik post
 *                       dan untuk pengguna yang di-@sebut (fitur Balas)
 *           update() -> Update komentar (hanya pemilik)
 *           remove() -> Delete komentar (pemilik atau admin)
 */
const pool = require('../config/db');
const { countWords, MAX_POST_WORDS } = require('../utils/validators');

// Query dasar komentar beserta data penulis
const COMMENT_SELECT = `
  SELECT c.id, c.post_id, c.content, c.created_at, c.updated_at,
         u.id AS user_id, u.full_name AS author, u.nickname, u.role
  FROM comments c
  JOIN users u ON u.id = c.user_id`;

// Validasi isi komentar
function contentError(content) {
  const words = countWords(content);
  if (words === 0) return 'Komentar tidak boleh kosong';
  if (words > MAX_POST_WORDS) return `Komentar maksimal ${MAX_POST_WORDS} kata`;
  return null;
}

// Ambil daftar @nickname dari isi komentar
function mentionsOf(content) {
  const found = content.match(/@[a-z0-9]+(\.[a-z0-9]+)*/g) || [];
  return [...new Set(found.map(m => m.slice(1)))];
}

// ===== READ + SEARCH: GET /posts/:id/comments?q=kata =====
exports.list = async (req, res) => {
  try {
    const q = (req.query.q || '').trim() || null;
    const r = await pool.query(
      `${COMMENT_SELECT}
       WHERE c.post_id = $1
         AND ($2::text IS NULL OR c.content ILIKE '%' || $2 || '%' OR u.full_name ILIKE '%' || $2 || '%')
       ORDER BY c.created_at ASC`,
      [req.params.id, q]
    );
    res.json(r.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== CREATE: POST /posts/:id/comments { content } =====
exports.create = async (req, res) => {
  try {
    const content = (req.body.content || '').trim();
    const err = contentError(content);
    if (err) return res.status(400).json({ error: err });

    const post = await pool.query('SELECT user_id FROM posts WHERE id = $1', [req.params.id]);
    if (post.rows.length === 0) return res.status(404).json({ error: 'Post tidak ditemukan' });

    const created = await pool.query(
      'INSERT INTO comments (post_id, user_id, content) VALUES ($1, $2, $3) RETURNING id',
      [req.params.id, req.user.id, content]
    );

    const me = await pool.query('SELECT full_name FROM users WHERE id = $1', [req.user.id]);
    const myName = me.rows[0].full_name;
    const ownerId = post.rows[0].user_id;

    // 1) Notifikasi untuk pemilik post (kecuali mengomentari post sendiri)
    if (ownerId !== req.user.id) {
      await pool.query(
        `INSERT INTO notifications (user_id, type, content, post_id, is_read)
         VALUES ($1, 'COMMENT', $2, $3, FALSE)`,
        [ownerId, `${myName} mengomentari post kamu`, req.params.id]
      );
    }

    // 2) Notifikasi untuk pengguna yang di-@sebut (selain diri sendiri dan pemilik post)
    const mentions = mentionsOf(content);
    if (mentions.length > 0) {
      const users = await pool.query(
        'SELECT id FROM users WHERE nickname = ANY($1::text[]) AND id <> $2 AND id <> $3',
        [mentions, req.user.id, ownerId]
      );
      for (const u of users.rows) {
        await pool.query(
          `INSERT INTO notifications (user_id, type, content, post_id, is_read)
           VALUES ($1, 'COMMENT', $2, $3, FALSE)`,
          [u.id, `${myName} membalas komentar kamu`, req.params.id]
        );
      }
    }

    const r = await pool.query(`${COMMENT_SELECT} WHERE c.id = $1`, [created.rows[0].id]);
    res.status(201).json(r.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== UPDATE: PUT /comments/:id { content } (hanya pemilik) =====
exports.update = async (req, res) => {
  try {
    const content = (req.body.content || '').trim();
    const err = contentError(content);
    if (err) return res.status(400).json({ error: err });

    const own = await pool.query('SELECT user_id FROM comments WHERE id = $1', [req.params.id]);
    if (own.rows.length === 0) return res.status(404).json({ error: 'Komentar tidak ditemukan' });
    if (own.rows[0].user_id !== req.user.id)
      return res.status(403).json({ error: 'Hanya pemilik yang dapat mengubah komentar ini' });

    await pool.query(
      'UPDATE comments SET content = $1, updated_at = NOW() WHERE id = $2',
      [content, req.params.id]
    );
    const r = await pool.query(`${COMMENT_SELECT} WHERE c.id = $1`, [req.params.id]);
    res.json(r.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== DELETE: DELETE /comments/:id (pemilik atau admin) =====
exports.remove = async (req, res) => {
  try {
    const own = await pool.query('SELECT user_id FROM comments WHERE id = $1', [req.params.id]);
    if (own.rows.length === 0) return res.status(404).json({ error: 'Komentar tidak ditemukan' });

    const isOwner = own.rows[0].user_id === req.user.id;
    const isAdmin = req.user.role === 'ADMIN';
    if (!isOwner && !isAdmin)
      return res.status(403).json({ error: 'Kamu tidak berhak menghapus komentar ini' });

    await pool.query('DELETE FROM comments WHERE id = $1', [req.params.id]);
    res.json({ message: 'Komentar dihapus' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};