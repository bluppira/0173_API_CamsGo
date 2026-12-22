/*
 * File    : server.js
 * Fungsi  : Titik masuk REST API CamsGo (Express).
 * Isi     : Middleware (CORS, JSON, log request) dan pendaftaran route:
 *           /auth, /users, /posts, /comments, /todos, /notifications
 */
require('dotenv').config();
const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// Log setiap request di terminal, contoh: 10:31:37 PM GET /posts
app.use((req, res, next) => {
  console.log(`${new Date().toLocaleTimeString('en-US')} ${req.method} ${req.originalUrl}`);
  next();
});

// ----- Route -----
app.use('/auth', require('./src/routes/auth'));
app.use('/users', require('./src/routes/users'));
app.use('/posts', require('./src/routes/posts'));
app.use('/comments', require('./src/routes/comments'));
app.use('/todos', require('./src/routes/todos'));
app.use('/notifications', require('./src/routes/notifications'));

// Cek server hidup
app.get('/', (req, res) => res.json({ message: 'CamsGo API berjalan' }));

// Route tidak ditemukan
app.use((req, res) => res.status(404).json({ error: 'Endpoint tidak ditemukan' }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server jalan di port ${PORT}`));