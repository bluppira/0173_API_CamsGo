/*
 * File    : posts.js
 * Fungsi  : Route fitur Post dan Komentar pada post.
 *           Semua route wajib login (verifyToken).
 */
const router = require('express').Router();
const verifyToken = require('../middleware/auth');
const c = require('../controllers/postController');
const comment = require('../controllers/commentController');

router.use(verifyToken); // semua endpoint post butuh access token

// ----- Post -----
router.get('/', c.list);              // Read + Search
router.get('/:id', c.detail);         // Read satu post
router.post('/', c.create);           // Create
router.put('/:id', c.update);         // Update (pemilik)
router.delete('/:id', c.remove);      // Delete (pemilik atau admin)
router.post('/:id/like', c.toggleLike);

// ----- Komentar pada post -----
router.get('/:id/comments', comment.list);     // Read + Search komentar
router.post('/:id/comments', comment.create);  // Create komentar

module.exports = router;