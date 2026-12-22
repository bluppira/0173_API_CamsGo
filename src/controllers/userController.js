/*
 * File    : userController.js
 * Fungsi  : Data pengguna.
 * Isi     : me()       -> data lengkap pengguna yang login (termasuk email)
 *           updateMe() -> ubah nama panggilan dan bio (REQ-PROF-1)
 *           profile()  -> profil publik pengguna lain (tanpa email), lihat saja
 *           posts()    -> daftar post milik seorang pengguna
 */
const pool = require('../config/db');

const NICKNAME = /^[a-z0-9]+(\.[a-z0-9]+)*$/;
const MAX_BIO = 160;

// Ambil hashtag dari isi post (sama dengan cara simpan hashtag di post)
function tagsOf(content) {
  const found = (content.match(/#(\w+)/g) || []).map(t => t.slice(1).toLowerCase());
  return [...new Set(found)].sort();
}

// ===== GET /users/me =====
exports.me = async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT id, full_name AS nama, email, role, nickname, bio, photo_url
       FROM users WHERE id = $1`,
      [req.user.id]
    );
    if (r.rows.length === 0) return res.status(404).json({ error: 'Pengguna tidak ditemukan' });
    res.json(r.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== PUT /users/me { nickname, bio } =====
exports.updateMe = async (req, res) => {
  try {
    const nickname = (req.body.nickname || '').trim().toLowerCase();
    const bio = (req.body.bio || '').trim();

    if (nickname.length < 3 || nickname.length > 30)
      return res.status(400).json({ error: 'Nama panggilan 3–30 karakter' });
    if (!NICKNAME.test(nickname))
      return res.status(400).json({ error: 'Nama panggilan hanya boleh huruf kecil, angka, dan titik' });
    if (bio.length > MAX_BIO)
      return res.status(400).json({ error: `Bio maksimal ${MAX_BIO} karakter` });

    const dup = await pool.query(
      'SELECT 1 FROM users WHERE nickname = $1 AND id <> $2',
      [nickname, req.user.id]
    );
    if (dup.rows.length > 0) return res.status(409).json({ error: 'Nama panggilan sudah dipakai' });

    const r = await pool.query(
      `UPDATE users SET nickname = $1, bio = $2 WHERE id = $3
       RETURNING id, full_name AS nama, email, role, nickname, bio, photo_url`,
      [nickname, bio || null, req.user.id]
    );
    res.json(r.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== GET /users/:id (profil publik, tanpa email) =====
exports.profile = async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT u.id, u.full_name AS nama, u.nickname, u.role, u.bio, u.photo_url,
              (SELECT COUNT(*)::int FROM posts p WHERE p.user_id = u.id) AS post_count
       FROM users u
       WHERE u.id = $1`,
      [req.params.id]
    );
    if (r.rows.length === 0) return res.status(404).json({ error: 'Pengguna tidak ditemukan' });
    res.json(r.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== GET /users/:id/posts =====
exports.posts = async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT p.id, p.content, p.image_url, p.created_at, p.updated_at,
              u.id AS user_id, u.full_name AS author, u.nickname, u.role,
              (SELECT COUNT(*)::int FROM post_likes l WHERE l.post_id = p.id) AS likes,
              (SELECT COUNT(*)::int FROM comments c WHERE c.post_id = p.id) AS comments,
              EXISTS (SELECT 1 FROM post_likes l WHERE l.post_id = p.id AND l.user_id = $2) AS liked
       FROM posts p
       JOIN users u ON u.id = p.user_id
       WHERE p.user_id = $1
       ORDER BY p.created_at DESC`,
      [req.params.id, req.user.id]
    );
    res.json(r.rows.map(row => ({ ...row, hashtags: tagsOf(row.content) })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};