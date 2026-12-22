/*
 * File    : comments.js
 * Fungsi  : Route ubah dan hapus komentar. Wajib login (verifyToken).
 *           Lihat dan tambah komentar ada di routes/posts.js (/posts/:id/comments).
 */
const router = require('express').Router();
const verifyToken = require('../middleware/auth');
const c = require('../controllers/commentController');

router.use(verifyToken);

router.put('/:id', c.update);     // Update (pemilik)
router.delete('/:id', c.remove);  // Delete (pemilik atau admin)

module.exports = router;