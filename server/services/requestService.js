const { query, withTransaction } = require('../db/pool');
const { AppError } = require('./validation');
const { todayString, addDays } = require('./dates');
const { RULES, feeOwed, loanDaysFor } = require('./businessRules');

const REQUEST_COLUMNS = `id, member_id AS "memberId", book_id AS "bookId",
    requested_at AS "requestedAt", status, decided_by AS "decidedBy", decided_at AS "decidedAt"`;

//  A member sees only their own requests, a librarian sees all of them
async function listRequests(role, userId, status) {
    const values = [];
    const where = [];

    if (role === 'member') {
        values.push(userId);
        where.push(`member_id = $${values.length}`);
    }

    if (status) {
        if (!['Pending', 'Approved', 'Denied', 'Cancelled'].includes(status)) {
            throw new AppError(400, 'Invalid request status.');
        }

        values.push(status);
        where.push(`status = $${values.length}`);
    }

    const sql = `SELECT ${REQUEST_COLUMNS} FROM loan_requests ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY requested_at DESC`;
    const result = await query(sql, values);
    return result.rows;
}

//  Checks every borrow rule for one member and one book
//  Returns the reason text when the member cannot borrow, or null when all is fine
async function borrowBlockReason(client, memberId, bookId, today, currentRequestId = null) {
    const memberResult = await client.query('SELECT id, status FROM members WHERE id = $1 FOR UPDATE', [memberId]);
    const member = memberResult.rows[0];
    if (!member) {
        throw new AppError(404, 'Member not found.');
    }

    if (member.status === 'Suspended') {
        return 'Your account is suspended.';
    }

    //  At most RULES.MAX_ACTIVE_LOANS active loans
    const active = await client.query(
        `SELECT COUNT(*)::integer AS count FROM loans WHERE member_id = $1 AND status = 'Active'`,
        [memberId]
    );

    if (active.rows[0].count >= RULES.MAX_ACTIVE_LOANS) {
        return `You already have ${RULES.MAX_ACTIVE_LOANS} books on loan.`;
    }

    //  No unpaid late fee on any loan
    const loanRows = await client.query(
        `SELECT expected_return_date AS "expectedReturnDate",
                actual_return_date AS "actualReturnDate", fee_status AS "feeStatus"
        FROM loans WHERE member_id = $1`,
        [memberId]
    );

    if (loanRows.rows.some((loan) => feeOwed(loan, today) > 0)) {
        return 'Pay your late fees before you borrow.';
    }

    //  One pending request per member and book
    const duplicate = await client.query(
        `SELECT EXISTS (
        SELECT 1 FROM loan_requests
            WHERE member_id = $1 AND book_id = $2 AND status = 'Pending'
            AND ($3::text IS NULL OR id <> $3)
        ) AS value`,
        [memberId, bookId, currentRequestId]
    );

    if (duplicate.rows[0].value) {
        return 'You already requested this book.';
    }

    //  No new request for a book the member already has on loan
    const alreadyBorrowed = await client.query(
        `SELECT EXISTS (
        SELECT 1 FROM loans l JOIN copies c ON c.id = l.copy_id
            WHERE l.member_id = $1 AND l.status = 'Active' AND c.book_id = $2
        ) AS value`,
        [memberId, bookId]
    );

    if (alreadyBorrowed.rows[0].value) {
        return 'You already borrowed this book.';
    }

    return null;
}

//  A member asks for a book, the app then checks the rules, then saves a Pending request
//  A suspended member gets 403, any other broken rule gets 400
async function createRequest(memberId, bookId) {
    if (typeof bookId !== 'string' || !bookId.trim()) {
        throw new AppError(400, 'bookId is required.');
    }
    
    return withTransaction(async (client) => {
        const book = await client.query('SELECT id FROM books WHERE id = $1', [bookId]);
        if (!book.rows[0]) {
            throw new AppError(404, 'Book not found.');
        }

        const reason = await borrowBlockReason(client, memberId, bookId, todayString());
        if (reason) {
            throw new AppError(reason === 'Your account is suspended.' ? 403 : 400, reason);
        }

        const result = await client.query(
        `INSERT INTO loan_requests (member_id, book_id) VALUES ($1, $2)
        RETURNING ${REQUEST_COLUMNS}`,
        [memberId, bookId]
        );

        return result.rows[0];
    });
}

//  A librarian approves or denies requests, a member cancels their own requests
//  Approve also creates the loan and marks the copy OnLoan, all in one transaction
async function updateRequest(requestId, status, actor) {
    if (!['Approved', 'Denied', 'Cancelled'].includes(status)) {
        throw new AppError(400, 'Use Approved, Denied, or Cancelled.');
    }

    if ((status === 'Cancelled' && actor.role !== 'member') || (status !== 'Cancelled' && actor.role !== 'librarian')) {
        throw new AppError(403, 'Not allowed.');
    }

    return withTransaction(async (client) => {
        const requestResult = await client.query(
        `SELECT id, member_id AS "memberId", book_id AS "bookId", status
            FROM loan_requests WHERE id = $1 FOR UPDATE`,
        [requestId]
        );

        const request = requestResult.rows[0];
        if (!request || (actor.role === 'member' && request.memberId !== actor.id)) {
            throw new AppError(404, 'Request not found.');
        }

        if (request.status !== 'Pending') {
            throw new AppError(400, 'Request is not pending.');
        }

        let loan = null;
        if (status === 'Approved') {
            //  The oldest Pending request for a book gets the copy first
            const older = await client.query(
                `SELECT 1 FROM loan_requests
                WHERE book_id = $1 AND status = 'Pending' AND id <> $2
                    AND requested_at < (SELECT requested_at FROM loan_requests WHERE id = $2)
                LIMIT 1`,
                [request.bookId, request.id]
            );
            if (older.rows.length > 0) {
                throw new AppError(400, 'An older request for this book is waiting. Approve or deny it first.');
            }

            // The librarian is allowed to approve, so a broken rule is always a 400 here
            const reason = await borrowBlockReason(client, request.memberId, request.bookId, todayString(), request.id);
            if (reason) {
                throw new AppError(400, reason);
            }

            const copyResult = await client.query(
                `SELECT id FROM copies
                WHERE book_id = $1 AND status = 'Available'
                ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED`,
                [request.bookId]
            );

            const copy = copyResult.rows[0];
            if (!copy) {
                throw new AppError(400, 'No copy is free yet.');
            }

            const bookResult = await client.query('SELECT publish_date AS "publishDate" FROM books WHERE id = $1', [request.bookId]);
            const today = todayString();
            // loanDaysFor needs the whole book object ({ publishDate }), not only the date text
            const dueDate = addDays(today, loanDaysFor(bookResult.rows[0], today));
            const loanResult = await client.query(
                `INSERT INTO loans (member_id, copy_id, request_id, loan_date, expected_return_date)
                VALUES ($1, $2, $3, $4, $5)
                RETURNING id, member_id AS "memberId", copy_id AS "copyId", request_id AS "requestId",
                        loan_date AS "loanDate", expected_return_date AS "expectedReturnDate",
                        actual_return_date AS "actualReturnDate", renew_count AS "renewCount",
                        late_fee AS "lateFee", fee_status AS "feeStatus", fee_paid_date AS "feePaidDate", status`,
                [request.memberId, copy.id, request.id, today, dueDate]
            );

            loan = loanResult.rows[0];
            await client.query(`UPDATE copies SET status = 'OnLoan' WHERE id = $1`, [copy.id]);
        }

        const updated = await client.query(
        `UPDATE loan_requests
            SET status = $2, decided_by = $3, decided_at = NOW()
            WHERE id = $1 RETURNING ${REQUEST_COLUMNS}`,
        [request.id, status, status === 'Cancelled' ? null : actor.id]
        );
        
        return { request: updated.rows[0], loan };
    });
}

module.exports = { listRequests, createRequest, updateRequest };