const { query, withTransaction } = require('../db/pool');
const { AppError } = require('./validation');

//  Column lists for SELECT and RETURNING
const BOOK_COLUMNS = `id, isbn, title, author, genre, language,
    publish_date AS "publishDate", cover_url AS "coverUrl"`;
const COPY_COLUMNS = `id, book_id AS "bookId", status`;

//  When it is the ISBN, send a 400 with the message for the ISBN field
//  Any other error is thrown again unchanged
function rethrowBookWriteError(error) {
    if (error?.code === '23505' && String(error.constraint || '').toLowerCase().includes('isbn')) {
        throw new AppError(400, 'Check the book details.', {
        isbn: 'This ISBN is already in the catalog.',
        });
    }
    throw error;
}

//  All books sorted by title
async function listBooks() {
    const result = await query(`SELECT ${BOOK_COLUMNS} FROM books ORDER BY title`);
    return result.rows;
}

//  All copies, grouped by book
async function listCopies() {
    const result = await query(`SELECT ${COPY_COLUMNS} FROM copies ORDER BY book_id, id`);
    return result.rows;
}

//  Adds the book and its copies in one transaction
async function createBook(fields, copyCount) {
    if (!Number.isInteger(copyCount) || copyCount < 1 || copyCount > 10) {
        throw new AppError(400, 'Check the book details.', { copies: 'Enter 1 to 10.' });
    }
    try {
        return await withTransaction(async (client) => {
        const inserted = await client.query(
            `INSERT INTO books (isbn, title, author, genre, language, publish_date, cover_url)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING ${BOOK_COLUMNS}`,
            [fields.isbn, fields.title, fields.author, fields.genre, fields.language, fields.publishDate, fields.coverUrl]
        );
        
        const book = inserted.rows[0];
        await addCopiesForBook(client, book.id, copyCount);
        return book;
        });
    }
    catch (error) {
        rethrowBookWriteError(error);
    }
}

//  Adds `count` new copies to a book. Call it inside a transaction
//  Locks the book row first, so two requests cannot take the same copy number
//  Copy id = C + book number + 3-digit copy number
async function addCopiesForBook(client, bookId, count) {
    await client.query('SELECT id FROM books WHERE id = $1 FOR UPDATE', [bookId]);
    const highest = await client.query(
        `SELECT COALESCE(MAX(RIGHT(id, 3)::integer), 0)::integer AS value
        FROM copies WHERE book_id = $1`,
        [bookId]
    );

    let next = highest.rows[0].value + 1;
    const copies = [];

    for (let index = 0; index < count; index += 1) {
        const id = `C${bookId.slice(1)}${String(next).padStart(3, '0')}`;
        const result = await client.query(
        `INSERT INTO copies (id, book_id, status) VALUES ($1, $2, 'Available')
        RETURNING ${COPY_COLUMNS}`,
        [id, bookId]
        );

        copies.push(result.rows[0]);
        next += 1;
    }
    return copies;
}

//  Replaces the details of one book
async function updateBook(bookId, fields) {
    try {
        const result = await query(
        `UPDATE books
            SET isbn = $2, title = $3, author = $4, genre = $5,
                language = $6, publish_date = $7, cover_url = $8
            WHERE id = $1
            RETURNING ${BOOK_COLUMNS}`,
        [bookId, fields.isbn, fields.title, fields.author, fields.genre, fields.language, fields.publishDate, fields.coverUrl]
        );

        //  No row updated means the id does not exist
        if (!result.rows[0]) {
            throw new AppError(404, 'Book not found.');
        }
        return result.rows[0];
    }
    
    catch (error) {
        rethrowBookWriteError(error);
    }
}

//  Blocked with a 400 when a copy is on loan or the book has loan history
async function deleteBook(bookId) {
    return withTransaction(async (client) => {
        const book = await client.query('SELECT id FROM books WHERE id = $1 FOR UPDATE', [bookId]);
        if (!book.rows[0]) {
            throw new AppError(404, 'Book not found.');
        }

        // An on-loan copy should produce the specific business-rule message
        const onLoan = await client.query(
        `SELECT EXISTS (SELECT 1 FROM copies WHERE book_id = $1 AND status = 'OnLoan') AS value`,
        [bookId]
        );

        if (onLoan.rows[0].value) throw new AppError(400, 'A copy is on loan.');

        //  Loans and requests keep pointing at the book, so a book with history stays in the catalog
        const history = await client.query(
        `SELECT
            EXISTS (SELECT 1 FROM loans l JOIN copies c ON c.id = l.copy_id WHERE c.book_id = $1)
            OR EXISTS (SELECT 1 FROM loan_requests r WHERE r.book_id = $1) AS has_history`,
        [bookId]
        );

        if (history.rows[0].has_history) {
            throw new AppError(400, 'This book has loan history, so it cannot be removed.');
        }

        await client.query('DELETE FROM books WHERE id = $1', [bookId]);
        return true;
    });
}

//  Adds one copy to an existing book
async function addCopy(bookId) {
    return withTransaction(async (client) => {
        const book = await client.query('SELECT id FROM books WHERE id = $1 FOR UPDATE', [bookId]);
        if (!book.rows[0]) {
            throw new AppError(404, 'Book not found.');
        }

        const rows = await addCopiesForBook(client, bookId, 1);
        return rows[0];
    });
}

//  Sets a copy to Available or Unavailable (a copy on loan cannot change)
async function setCopyStatus(copyId, status) {
    if (!['Available', 'Unavailable'].includes(status)) {
        throw new AppError(400, 'Use Available or Unavailable.');
    }

    return withTransaction(async (client) => {
    const copy = await client.query('SELECT id, status FROM copies WHERE id = $1 FOR UPDATE', [copyId]);
    if (!copy.rows[0]) {
        throw new AppError(404, 'Copy not found.');
    }

    if (copy.rows[0].status === 'OnLoan') {
        throw new AppError(400, 'This copy is currently on loan.');
    }
    const result = await client.query(
        `UPDATE copies SET status = $2 WHERE id = $1 RETURNING ${COPY_COLUMNS}`,
        [copyId, status]
    );
    return result.rows[0];
  });
}

module.exports = { listBooks, listCopies, createBook, updateBook, deleteBook, addCopy, setCopyStatus };