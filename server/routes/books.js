const express = require('express');
const requireLogin = require('../middleware/requireLogin');
const requireRole = require('../middleware/requireRole');
const bookService = require('../services/bookService');
const { requireBookBody } = require('../services/validation');

const router = express.Router();

//  GET /api/books: any logged-in user
router.get('/', requireLogin, async (req, res) => {
    const books = await bookService.listBooks();
    return res.json({ books });
});

//  POST /api/books: add a book with its copies (librarian only)
router.post('/', requireLogin, requireRole('librarian'), async (req, res) => {
    const fields = requireBookBody(req.body);
    const copyCount = req.body?.copies == null ? 1 : Number(req.body.copies);
    const book = await bookService.createBook(fields, copyCount);
    return res.status(201).json({ book });
});

//  PUT /api/books/:id: edit a book (librarian only)
router.put('/:id', requireLogin, requireRole('librarian'), async (req, res) => {
    const fields = requireBookBody(req.body);
    const book = await bookService.updateBook(req.params.id, fields);
    return res.json({ book });
});

//  DELETE /api/books/:id: remove a book (librarian only), 204 means done and has nothing to send back
router.delete('/:id', requireLogin, requireRole('librarian'), async (req, res) => {
    await bookService.deleteBook(req.params.id);
    return res.status(204).end();
});

//  POST /api/books/:id/copies: add one copy (librarian only)
router.post('/:id/copies', requireLogin, requireRole('librarian'), async (req, res) => {
    const copy = await bookService.addCopy(req.params.id);
    return res.status(201).json({ copy });
});

module.exports = router;