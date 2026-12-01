const { query, withTransaction } = require('../db/pool');
const { AppError } = require('./validation');
const { todayString, daysBetween, addDays } = require('./dates');
const { renewalDaysError } = require('./businessRules');

const RENEWAL_COLUMNS = `id, loan_id AS "loanId", requested_at AS "requestedAt", status,
    decided_by AS "decidedBy", decided_at AS "decidedAt", new_return_date AS "newReturnDate"`;

async function listRenewals(role, userId, status) {
    const values = [];
    const where = [];
    if (role === 'member') {
        values.push(userId);
        where.push(`l.member_id = $${values.length}`);
    }

    if (status) {
        if (!['Pending', 'Approved', 'Denied'].includes(status)) {
            throw new AppError(400, 'Invalid renewal status.');
        }

        values.push(status);
        where.push(`rr.status = $${values.length}`);
    }

    const result = await query(
        `SELECT rr.id, rr.loan_id AS "loanId", rr.requested_at AS "requestedAt", rr.status,
                rr.decided_by AS "decidedBy", rr.decided_at AS "decidedAt",
                rr.new_return_date AS "newReturnDate"
        FROM renewal_requests rr JOIN loans l ON l.id = rr.loan_id
        ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY rr.requested_at DESC`,
        values
    );

    return result.rows;
}

async function createRenewal(memberId, loanId, extraDays) {
    const daysError = renewalDaysError(extraDays);
    if (daysError) {
        throw new AppError(400, daysError);
    }

    return withTransaction(async (client) => {
        const result = await client.query(
            `SELECT l.id, l.member_id AS "memberId", l.status AS "loanStatus",
                    l.expected_return_date AS "expectedReturnDate", l.renew_count AS "renewCount",
                    m.status AS "memberStatus", c.book_id AS "bookId"
                FROM loans l
                JOIN members m ON m.id = l.member_id
                JOIN copies c ON c.id = l.copy_id
                WHERE l.id = $1 AND l.member_id = $2
                FOR UPDATE OF l`,
            [loanId, memberId]
        );
        
        const loan = result.rows[0];
        if (!loan) {
            throw new AppError(404, 'Loan not found.');
        }

        if (loan.loanStatus !== 'Active') {
            throw new AppError(400, 'This loan is not active.');
        }

        if (loan.memberStatus === 'Suspended') {
            throw new AppError(403, 'Your account is suspended.');
        }

        if (loan.renewCount >= 1) {
            throw new AppError(400, 'This loan was already renewed once.');
        }

        if (daysBetween(loan.expectedReturnDate, todayString()) > 0) {
            throw new AppError(400, 'Overdue loans cannot be renewed.');
        }

        const pending = await client.query(
            `SELECT EXISTS (SELECT 1 FROM renewal_requests WHERE loan_id = $1 AND status = 'Pending') AS value`,
            [loanId]
        );

        if (pending.rows[0].value) {
            throw new AppError(400, 'Renewal already requested.');
        }

        const waiting = await client.query(
            `SELECT EXISTS (
                SELECT 1 FROM loan_requests
                WHERE book_id = $1 AND status = 'Pending' AND member_id <> $2
            ) AS value`,
            [loan.bookId, memberId]
        );

        if (waiting.rows[0].value) {
            throw new AppError(400, 'Another member is waiting for this book.');
        }

        const newReturnDate = addDays(loan.expectedReturnDate, extraDays);
        const inserted = await client.query(
            `INSERT INTO renewal_requests (loan_id, new_return_date)
            VALUES ($1, $2) RETURNING ${RENEWAL_COLUMNS}`,
            [loanId, newReturnDate]
        );

        return inserted.rows[0];
    });
}

async function updateRenewal(renewalId, status, librarianId) {
    if (!['Approved', 'Denied'].includes(status)) {
        throw new AppError(400, 'Use Approved or Denied.');
    }

    return withTransaction(async (client) => {
        const result = await client.query(
            `SELECT id, loan_id AS "loanId", status, new_return_date AS "newReturnDate"
                FROM renewal_requests WHERE id = $1 FOR UPDATE`,
            [renewalId]
        );

        const renewal = result.rows[0];
        if (!renewal) {
            throw new AppError(404, 'Renewal request not found.');
        }

        if (renewal.status !== 'Pending') {
            throw new AppError(400, 'Renewal is not pending.');
        }

        if (status === 'Approved') {
            const loanResult = await client.query(
                `SELECT l.id, l.status, l.member_id AS "memberId", l.renew_count AS "renewCount",
                        l.expected_return_date AS "expectedReturnDate", c.book_id AS "bookId"
                FROM loans l JOIN copies c ON c.id = l.copy_id
                WHERE l.id = $1 FOR UPDATE OF l`,
                [renewal.loanId]
            );
            
            const loan = loanResult.rows[0];

            if (!loan || loan.status !== 'Active') {
                throw new AppError(400, 'The loan is not active anymore.');
            }

            if (loan.renewCount >= 1) {
                throw new AppError(400, 'This loan was already renewed once.');
            }

            if (daysBetween(loan.expectedReturnDate, todayString()) > 0) {
                throw new AppError(400, 'Overdue loans cannot be renewed.');
            }

            const waiting = await client.query(
                `SELECT EXISTS (SELECT 1 FROM loan_requests
                WHERE book_id = $1 AND status = 'Pending' AND member_id <> $2) AS value`,
                [loan.bookId, loan.memberId]
            );

            if (waiting.rows[0].value) {
                throw new AppError(400, 'Another member is waiting for this book.');
            }

            await client.query(
                `UPDATE loans SET renew_count = renew_count + 1, expected_return_date = $2 WHERE id = $1`,
                [loan.id, renewal.newReturnDate]
            );
        }

        const updated = await client.query(
            `UPDATE renewal_requests
                SET status = $2, decided_by = $3, decided_at = NOW()
                WHERE id = $1 RETURNING ${RENEWAL_COLUMNS}`,
            [renewalId, status, librarianId]
        );
        
        return updated.rows[0];
    });
}

module.exports = { listRenewals, createRenewal, updateRenewal };