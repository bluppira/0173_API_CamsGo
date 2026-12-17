const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
require('dotenv').config();

// ===== PEMBUAT TOKEN =====
// Access token berumur 15 menit, refresh token 7 hari
const makeAccessToken = (user) =>
  jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '15m' });

const makeRefreshToken = (user) =>
  jwt.sign({ id: user.id }, process.env.JWT_REFRESH_SECRET, { expiresIn: '7d' });

// Bentuk data user yang dikirim ke aplikasi (key "nama" dipertahankan agar Android tidak berubah)
const publicUser = (u) => ({ id: u.id, nama: u.full_name, email: u.email, role: u.role });

// Membuat sepasang token, menyimpan refresh token ke database, lalu menyusun respons
async function issueSession(user) {
  const accessToken = makeAccessToken(user);
  const refreshToken = makeRefreshToken(user);
  await pool.query(
    `INSERT INTO refresh_tokens (user_id, token, expired_at)
     VALUES ($1, $2, NOW() + INTERVAL '7 days')`,
    [user.id, refreshToken]
  );
  return { accessToken, refreshToken, user: publicUser(user) };
}

// ===== AKTIVASI AKUN (login pertama): menggantikan register + OTP =====
exports.activate = async (req, res) => {
  try {
    const { nama, email, password } = req.body;
    if (!nama || !email || !password)
      return res.status(400).json({ error: 'Nama, email, dan password wajib diisi' });
    if (password.length < 6)
      return res.status(400).json({ error: 'Password minimal 6 karakter' });

    // Hanya email kampus yang boleh (mencegah akun anonim)
    const domain = process.env.ALLOWED_EMAIL_DOMAIN;
    const mail = email.trim().toLowerCase();
    if (!mail.endsWith('@' + domain))
      return res.status(400).json({ error: `Gunakan email kampus (@${domain})` });

    const exists = await pool.query('SELECT id FROM users WHERE email = $1', [mail]);
    if (exists.rows.length > 0)
      return res.status(409).json({ error: 'Email sudah diaktivasi, silakan masuk' });

    // Password disimpan dalam bentuk hash, tidak pernah dalam teks asli
    const hash = await bcrypt.hash(password, 10);
    const created = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, is_verified)
       VALUES ($1, $2, $3, TRUE)
       RETURNING id, full_name, email, role`,
      [nama.trim(), mail, hash]
    );

    // Akun langsung aktif dan pengguna otomatis masuk
    res.status(201).json(await issueSession(created.rows[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== LOGIN =====
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    const r = await pool.query('SELECT * FROM users WHERE email = $1', [(email || '').trim().toLowerCase()]);
    const user = r.rows[0];
    if (!user || !(await bcrypt.compare(password || '', user.password_hash)))
      return res.status(401).json({ error: 'Email atau password salah' });
    if (!user.is_active)
      return res.status(403).json({ error: 'Akun dinonaktifkan oleh admin' });

    res.json(await issueSession(user));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== REFRESH: minta access token baru memakai refresh token =====
exports.refresh = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return res.status(400).json({ error: 'Refresh token wajib diisi' });

    let payload;
    try {
      payload = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    } catch {
      return res.status(401).json({ error: 'Refresh token tidak valid' });
    }

    const t = await pool.query(
      `SELECT id FROM refresh_tokens
       WHERE token = $1 AND revoked = FALSE AND expired_at > NOW()`,
      [refreshToken]
    );
    if (t.rows.length === 0)
      return res.status(401).json({ error: 'Refresh token sudah dicabut atau kedaluwarsa' });

    const u = await pool.query('SELECT id, role, is_active FROM users WHERE id = $1', [payload.id]);
    if (u.rows.length === 0 || !u.rows[0].is_active)
      return res.status(401).json({ error: 'Akun tidak aktif' });

    res.json({ accessToken: makeAccessToken(u.rows[0]) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== LOGOUT: mencabut refresh token =====
exports.logout = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    await pool.query('UPDATE refresh_tokens SET revoked = TRUE WHERE token = $1', [refreshToken]);
    res.json({ message: 'Logout berhasil' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};