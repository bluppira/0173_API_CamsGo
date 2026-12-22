/*
 * File    : users.js
 * Fungsi  : Route data pengguna. Wajib login (verifyToken).
 *           /me ditulis sebelum /:id agar tidak tertukar.
 */
const router = require('express').Router();
const verifyToken = require('../middleware/auth');
const c = require('../controllers/userController');

router.use(verifyToken);

router.get('/me', c.me);           // data sendiri
router.put('/me', c.updateMe);     // ubah nama panggilan dan bio
router.get('/:id', c.profile);     // profil publik pengguna lain
router.get('/:id/posts', c.posts); // post milik pengguna tersebut

module.exports = router;