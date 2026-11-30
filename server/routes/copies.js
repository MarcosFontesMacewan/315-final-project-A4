const express = require('express');
const requireLogin = require('../middleware/requireLogin');
const requireRole = require('../middleware/requireRole');
const bookService = require('../services/bookService');

const router = express.Router();

router.get('/', requireLogin, async (req, res) => {
    const copies = await bookService.listCopies();
    return res.json({ copies });
});

//  PUT /api/copies/:id with { status }: Available or Unavailable (librarian only)
router.put('/:id', requireLogin, requireRole('librarian'), async (req, res) => {
    const copy = await bookService.setCopyStatus(req.params.id, req.body?.status);
    return res.json({ copy });
});

module.exports = router;