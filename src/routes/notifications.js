/*
 * File    : notifications.js
 * Fungsi  : Route fitur Notifikasi. Wajib login (verifyToken).
 *           /read-all dan /unread-count ditulis sebelum /:id agar tidak tertukar.
 */
const router = require('express').Router();
const verifyToken = require('../middleware/auth');
const c = require('../controllers/notificationController');

router.use(verifyToken);

router.get('/', c.list);                 // Read + Search
router.get('/unread-count', c.unreadCount);
router.patch('/read-all', c.markAllRead); // Update semua
router.patch('/:id/read', c.markRead);    // Update satu
router.delete('/:id', c.remove);          // Delete

module.exports = router;