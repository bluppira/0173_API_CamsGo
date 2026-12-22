/*
 * File    : todos.js
 * Fungsi  : Route fitur To Do List. Semua route wajib login (verifyToken).
 */
const router = require('express').Router();
const verifyToken = require('../middleware/auth');
const c = require('../controllers/todoController');

router.use(verifyToken);

router.get('/', c.list);              // Read + Search
router.get('/:id', c.detail);         // Read satu tugas
router.post('/', c.create);           // Create
router.put('/:id', c.update);         // Update
router.patch('/:id/done', c.setDone); // Tandai selesai
router.delete('/:id', c.remove);      // Delete

module.exports = router;