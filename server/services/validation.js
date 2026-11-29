const { addDays } = require('./dates');

//  An error with an HTTP status
class AppError extends Error {
    constructor(status, message, fields) {
        super(message);
        this.status = status;
        this.fields = fields;
    }
}

//  Removes spaces and dashes from an ISBN and makes the X capital
function normalizeIsbn(value) {
    return String(value || '').replace(/[\s-]/g, '').toUpperCase();
}
  
//  True only for real dates in YYYY-MM-DD form (2026-02-30 is rejected)
function isRealDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    
    try {
        return addDays(value, 0) === value;
    } 
    catch {
        return false;
    }
}

//  Checks the book form data on the server
//  Returns { fields, isbn } and an empty `fields` object means all good
function validateBookBody(body = {}) {
    const fields = {};
    const isbn = normalizeIsbn(body.isbn);
    
    if (!/^(\d{9}[\dX]|\d{13})$/.test(isbn)) fields.isbn = 'Enter 10 or 13 ISBN digits.';
  
    for (const key of ['title', 'author', 'genre', 'language']) {
        if (typeof body[key] !== 'string' || !body[key].trim()) fields[key] = 'Required.';
    }

    if (typeof body.publishDate !== 'string' || !isRealDate(body.publishDate.trim())) {
        fields.publishDate = 'Enter a real date in YYYY-MM-DD format.';
    }

    if (body.coverUrl != null && typeof body.coverUrl !== 'string') {
        fields.coverUrl = 'Cover URL must be text.';
    }

    return { fields, isbn };
  }
  
// Same check as above, but throws a 400 error if something is wrong
// On success it returns clean values (trimmed, ISBN normalized)
function requireBookBody(body) {
    const result = validateBookBody(body);

    if (Object.keys(result.fields).length) {
        throw new AppError(400, 'Check the book details.', result.fields);
    }

    return {
        isbn: result.isbn,
        title: body.title.trim(),
        author: body.author.trim(),
        genre: body.genre.trim(),
        language: body.language.trim(),
        publishDate: body.publishDate.trim(),
        coverUrl: typeof body.coverUrl === 'string' && body.coverUrl.trim() ? body.coverUrl.trim() : null,
    };
}

module.exports = { AppError, validateBookBody, requireBookBody };