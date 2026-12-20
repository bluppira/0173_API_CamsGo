const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { DOMAIN, isValidCampusEmail, isValidPassword } = require('../utils/validators');
require('dotenv').config();

// ===== PEMBUAT TOKEN =====
const makeAccessToken = (user) =>
  jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '15m' });

const makeRefreshToken = (user) =>
  jwt.sign({ id: user.id }, process.env.JWT_REFRESH_SECRET, { expiresIn: '7d' });

// Data user yang dikirim ke aplikasi (sesuai kolom USER di SRS)
const publicUser = (u) => ({
  id: u.id, nama: u.full_name, email: u.email, role: u.role, nickname: u.nickname
});

// Membuat sepasang token dan menyimpan refresh token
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

// "safira.dwi.ft24" -> "Safira Dwi" (bagian yang berisi angka dibuang)
function nameFromEmail(localPart) {
  const words = localPart.split('.').filter((w) => w && !/\d/.test(w));
  const name = words.map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
  return name || localPart;
}

// ===== AKTIVASI AKUN (login pertama), REQ-AUTH-1 =====
exports.activate = async (req, res) => {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    const password = req.body.password || '';

    if (!isValidCampusEmail(email))
      return res.status(400).json({
        error: `Email tidak valid. Gunakan email kampus tanpa simbol (contoh: nama.nim@${DOMAIN})`
      });
    if (!isValidPassword(password))
      return res.status(400).json({ error: 'Password 6–64 karakter, hanya huruf dan angka' });

    const exists = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (exists.rows.length > 0)
      return res.status(409).json({ error: 'Akun sudah aktif, silakan masuk' });

    // Nama dan nama panggilan diambil dari email, tidak diisi pengguna
    const local = email.split('@')[0];
    const hash = await bcrypt.hash(password, 10);
    const created = await pool.query(
      `INSERT INTO users (full_name, nickname, email, password_hash, is_verified)
       VALUES ($1, $2, $3, $4, TRUE)
       RETURNING id, full_name, nickname, email, role`,
      [nameFromEmail(local), local, email, hash]
    );

    res.status(201).json(await issueSession(created.rows[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== LOGIN =====
exports.login = async (req, res) => {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    const password = req.body.password || '';

    if (!isValidCampusEmail(email))
      return res.status(400).json({ error: 'Format email tidak valid' });

    const r = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = r.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash)))
      return res.status(401).json({ error: 'Email atau password salah' });
    if (!user.is_active)
      return res.status(403).json({ error: 'Akun dinonaktifkan oleh admin' });

    res.json(await issueSession(user));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ===== REFRESH TOKEN =====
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

// ===== LOGOUT =====
exports.logout = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    await pool.query('UPDATE refresh_tokens SET revoked = TRUE WHERE token = $1', [refreshToken]);
    res.json({ message: 'Logout berhasil' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};