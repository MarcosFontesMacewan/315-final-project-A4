const { query, withTransaction } = require('../db/pool');
const { AppError } = require('./validation');
const { todayString } = require('./dates');
const { daysOverdue, feeOwed, feeForDates } = require('./businessRules');

const LOAN_SELECT = `SELECT
    l.id,
    l.member_id AS "memberId",
    l.copy_id AS "copyId",
    c.book_id AS "bookId",
    l.request_id AS "requestId",
    l.loan_date AS "loanDate",
    l.expected_return_date AS "expectedReturnDate",
    l.actual_return_date AS "actualReturnDate",
    l.renew_count AS "renewCount",
    l.late_fee AS "lateFee",
    l.fee_status AS "feeStatus",
    l.fee_paid_date AS "feePaidDate",
    l.status
    FROM loans l JOIN copies c ON c.id = l.copy_id`;

//  Adds how many days late, and the fee the member owes now
function withMoney(loan, today) {
    return {
        ...loan,
        daysOverdue: daysOverdue(loan, today),
        feeOwed: feeOwed(loan, today),
    };
}

//  A member sees only their own loans, a librarian sees all of them
async function listLoans(role, userId, status) {
    const today = todayString();
    const values = [];
    const where = [];
    if (role === 'member') {
        values.push(userId);
        where.push(`l.member_id = $${values.length}`);
    }

    if (status) {
        if (!['Active', 'Returned'].includes(status)) {
            throw new AppError(400, 'Invalid loan status.');
        }
        values.push(status);
        where.push(`l.status = $${values.length}`);
    }

    const sql = `${LOAN_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY l.loan_date DESC, l.id`;
    const result = await query(sql, values);
    return result.rows.map((loan) => withMoney(loan, today));
}

//  Closes the loan and frees the copy
//  If the loan is late, then the fee is saved and the fee status becomes Unpaid
async function returnLoan(loanId) {
    return withTransaction(async (client) => {
        const result = await client.query(
            `SELECT id, copy_id AS "copyId", expected_return_date AS "expectedReturnDate",
                    fee_status AS "feeStatus", status
                FROM loans WHERE id = $1 FOR UPDATE`,
            [loanId]
        );

        const loan = result.rows[0];
        if (!loan) {
            throw new AppError(404, 'Loan not found.');
        }

        if (loan.status !== 'Active') {
            throw new AppError(400, 'Loan is not active.');
        }

        const today = todayString();
        const fee = feeForDates(loan.expectedReturnDate, today, loan.feeStatus);
        await client.query(
            `UPDATE loans
                SET status = 'Returned', actual_return_date = $2,
                    late_fee = CASE WHEN $3 > 0 THEN $3 ELSE late_fee END,
                    fee_status = CASE WHEN $3 > 0 THEN 'Unpaid'::fee_status ELSE fee_status END
                WHERE id = $1`,
            [loanId, today, fee]
        );
        await client.query(`UPDATE copies SET status = 'Available' WHERE id = $1`, [loan.copyId]);

        //  Read the loan again with LOAN_SELECT so it has the same fields as the list
        const updated = await client.query(`${LOAN_SELECT} WHERE l.id = $1`, [loanId]);
        return withMoney(updated.rows[0], today);
    });
}

//  Marks the fee of one of their own loans as Paid
//  The card details never reach the server such that the browser would only asks to pay the loan
async function payFee(loanId, memberId) {
    return withTransaction(async (client) => {
        const result = await client.query(
            `SELECT id, member_id AS "memberId", expected_return_date AS "expectedReturnDate",
                    actual_return_date AS "actualReturnDate", fee_status AS "feeStatus"
                FROM loans WHERE id = $1 AND member_id = $2 FOR UPDATE`,
            [loanId, memberId]
        );
        
        const loan = result.rows[0];
        if (!loan) {
            throw new AppError(404, 'Loan not found.');
        }

        const today = todayString();
        const fee = feeForDates(loan.expectedReturnDate, loan.actualReturnDate || today, loan.feeStatus);
        if (fee === 0) {
            throw new AppError(400, 'Nothing to pay on this loan.');
        }

        await client.query(
            `UPDATE loans SET fee_status = 'Paid', late_fee = $2, fee_paid_date = $3 WHERE id = $1`,
        [loanId, fee, today]
        );

        return { amount: fee };
    });
}

module.exports = { listLoans, returnLoan, payFee, withMoney };