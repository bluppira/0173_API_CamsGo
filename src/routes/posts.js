/*
 * File    : posts.js
 * Fungsi  : Daftar route fitur Post. Semua route wajib login (verifyToken).
 */
const router = require('express').Router();
const verifyToken = require('../middleware/auth');
const c = require('../controllers/postController');

router.use(verifyToken); // semua endpoint post butuh access token

router.get('/', c.list);              // Read + Search
router.get('/:id', c.detail);         // Read satu post
router.post('/', c.create);           // Create
router.put('/:id', c.update);         // Update (pemilik)
router.delete('/:id', c.remove);      // Delete (pemilik atau admin)
router.post('/:id/like', c.toggleLike);

module.exports = router;