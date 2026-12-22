/*
 * File    : todoController.js
 * Fungsi  : Logika fitur To Do List (CRUDS) sesuai SRS. Hanya pemilik yang
 *           dapat melihat dan mengelola tugasnya.
 * Isi     : list()    -> Read + Search (judul atau mata kuliah)
 *           detail()  -> Read satu tugas
 *           create()  -> Create (judul wajib, tenggat wajib dan di masa depan)
 *           update()  -> Update (tenggat baru tidak boleh lewat)
 *           setDone() -> tandai selesai / belum selesai
 *           remove()  -> Delete
 */
const pool = require('../config/db');
const { isFutureDate } = require('../utils/validators');

// Query dasar tugas beserta nama mata kuliah (jika dikaitkan ke channel)
const TODO_SELECT = `
  SELECT t.id, t.title, t.description, t.due_date, t.is_done, t.channel_id,
         t.created_at, ch.name AS course_name, ch.course_code
  FROM todos t
  LEFT JOIN channels ch ON ch.id = t.channel_id`;

// Validasi isi form tugas
function validate(body, requireFuture) {
  const title = (body.title || '').trim();
  if (!title) return 'Judul tugas wajib diisi';
  if (title.length > 100) return 'Judul maksimal 100 karakter';
  if (!body.due_date) return 'Tenggat wajib diisi';
  if (isNaN(new Date(body.due_date).getTime())) return 'Format tenggat tidak valid';
  if (requireFuture && !isFutureDate(body.due_date))
    return 'Tenggat tidak boleh waktu yang sudah lewat';
  return null;
}

// Ambil satu tugas milik pengguna (null jika bukan miliknya)
async function findOwn(id, userId) {
  const r = await pool.query(`${TODO_SELECT} WHERE t.id = $1 AND t.user_id = $2`, [id, userId]);
  return r.rows[0] || null;
}

// ===== READ + SEARCH: GET /todos?q=kata =====
exports.list = async (req, res) => {
  try {
    const q = (req.query.q || '').trim() || null;
    const r = await pool.query(
      `${TODO_SELECT}
       WHERE t.user_id = $1
         AND ($2::text IS NULL
              OR t.title ILIKE '%' || $2 || '%'
              OR ch.name ILIKE '%' || $2 || '%'
              OR ch.course_code ILIKE '%' || $2 || '%')
       ORDER BY t.is_done ASC, t.due_date ASC`,
      [req.user.id, q]
    );
    res.json(r.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== READ satu tugas: GET /todos/:id =====
exports.detail = async (req, res) => {
  try {
    const todo = await findOwn(req.params.id, req.user.id);
    if (!todo) return res.status(404).json({ error: 'Tugas tidak ditemukan' });
    res.json(todo);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== CREATE: POST /todos { title, description?, due_date, channel_id? } =====
exports.create = async (req, res) => {
  try {
    const err = validate(req.body, true);
    if (err) return res.status(400).json({ error: err });

    const r = await pool.query(
      `INSERT INTO todos (user_id, title, description, due_date, channel_id)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [
        req.user.id,
        req.body.title.trim(),
        (req.body.description || '').trim() || null,
        req.body.due_date,
        req.body.channel_id || null,
      ]
    );
    res.status(201).json(await findOwn(r.rows[0].id, req.user.id));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== UPDATE: PUT /todos/:id =====
exports.update = async (req, res) => {
  try {
    const old = await findOwn(req.params.id, req.user.id);
    if (!old) return res.status(404).json({ error: 'Tugas tidak ditemukan' });

    // Tenggat hanya wajib di masa depan jika diubah
    const dueChanged = new Date(req.body.due_date).getTime() !== new Date(old.due_date).getTime();
    const err = validate(req.body, dueChanged);
    if (err) return res.status(400).json({ error: err });

    await pool.query(
      `UPDATE todos SET title = $1, description = $2, due_date = $3, channel_id = $4
       WHERE id = $5 AND user_id = $6`,
      [
        req.body.title.trim(),
        (req.body.description || '').trim() || null,
        req.body.due_date,
        req.body.channel_id || null,
        req.params.id,
        req.user.id,
      ]
    );
    res.json(await findOwn(req.params.id, req.user.id));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== TANDAI SELESAI: PATCH /todos/:id/done { is_done } =====
exports.setDone = async (req, res) => {
  try {
    const r = await pool.query(
      'UPDATE todos SET is_done = $1 WHERE id = $2 AND user_id = $3',
      [req.body.is_done === true, req.params.id, req.user.id]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: 'Tugas tidak ditemukan' });
    res.json(await findOwn(req.params.id, req.user.id));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== DELETE: DELETE /todos/:id =====
exports.remove = async (req, res) => {
  try {
    const r = await pool.query(
      'DELETE FROM todos WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: 'Tugas tidak ditemukan' });
    res.json({ message: 'Tugas dihapus' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};