/*
 * File    : server.js
 * Fungsi  : Titik masuk REST API CamsGo (Express).
 * Isi     : Middleware (CORS, JSON, log request), route:
 *           /auth, /posts (+ /posts/:id/comments), /comments, /todos,
 *           / (cek server dan database), /users/me (data pengguna login).
 */
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const pool = require('./src/config/db');
const verifyToken = require('./src/middleware/auth');

const app = express();
app.use(cors());
app.use(express.json());

// Mencatat setiap request yang masuk (memudahkan cek koneksi dari aplikasi)
app.use((req, res, next) => {
  console.log(new Date().toLocaleTimeString(), req.method, req.url);
  next();
});

// ----- Route fitur -----
app.use('/auth', require('./src/routes/auth'));
app.use('/posts', require('./src/routes/posts'));        // termasuk /posts/:id/comments
app.use('/comments', require('./src/routes/comments'));  // ubah dan hapus komentar
app.use('/todos', require('./src/routes/todos'));

// ----- Cek server dan koneksi database -----
app.get('/', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW()');
    res.json({ message: 'CamsGo API jalan', time: result.rows[0].now });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ----- Data pengguna yang sedang login -----
app.get('/users/me', verifyToken, async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT id, full_name AS nama, email, role, nickname, bio, photo_url
       FROM users WHERE id = $1`,
      [req.user.id]
    );
    res.json(r.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server jalan di port ${PORT}`));