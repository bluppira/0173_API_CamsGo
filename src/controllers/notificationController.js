/*
 * File    : notificationController.js
 * Fungsi  : Logika fitur Notifikasi sesuai SRS REQ-NOTIF-1 s.d. 4.
 * Isi     : list()        -> Read + Search (kata kunci dan tipe)
 *           unreadCount() -> jumlah belum dibaca (lencana ikon lonceng)
 *           markRead()    -> Update: tandai satu notifikasi terbaca
 *           markAllRead() -> Update: tandai semua terbaca
 *           remove()      -> Delete notifikasi milik sendiri
 *           Semua hanya untuk notifikasi milik pengguna yang login.
 */
const pool = require('../config/db');

const NOTIF_COLUMNS = 'id, type, content, post_id, channel_id, is_read, created_at';

// ===== READ + SEARCH: GET /notifications?q=kata&type=COMMENT =====
exports.list = async (req, res) => {
  try {
    const q = (req.query.q || '').trim() || null;
    const type = (req.query.type || '').trim().toUpperCase() || null;
    const r = await pool.query(
      `SELECT ${NOTIF_COLUMNS}
       FROM notifications
       WHERE user_id = $1
         AND ($2::text IS NULL OR content ILIKE '%' || $2 || '%')
         AND ($3::text IS NULL OR type = $3)
       ORDER BY created_at DESC
       LIMIT 100`,
      [req.user.id, q, type]
    );
    res.json(r.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== GET /notifications/unread-count =====
exports.unreadCount = async (req, res) => {
  try {
    const r = await pool.query(
      'SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = $1 AND is_read = FALSE',
      [req.user.id]
    );
    res.json(r.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== UPDATE: PATCH /notifications/:id/read =====
exports.markRead = async (req, res) => {
  try {
    const r = await pool.query(
      `UPDATE notifications SET is_read = TRUE
       WHERE id = $1 AND user_id = $2
       RETURNING ${NOTIF_COLUMNS}`,
      [req.params.id, req.user.id]
    );
    if (r.rows.length === 0) return res.status(404).json({ error: 'Notifikasi tidak ditemukan' });
    res.json(r.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== UPDATE: PATCH /notifications/read-all =====
exports.markAllRead = async (req, res) => {
  try {
    await pool.query(
      'UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE',
      [req.user.id]
    );
    res.json({ message: 'Semua notifikasi ditandai terbaca' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== DELETE: DELETE /notifications/:id =====
exports.remove = async (req, res) => {
  try {
    const r = await pool.query(
      'DELETE FROM notifications WHERE id = $1 AND user_id = $2 RETURNING id',
      [req.params.id, req.user.id]
    );
    if (r.rows.length === 0) return res.status(404).json({ error: 'Notifikasi tidak ditemukan' });
    res.json({ message: 'Notifikasi dihapus' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};