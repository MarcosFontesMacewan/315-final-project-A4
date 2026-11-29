const { query, withTransaction } = require('../db/pool');
const { todayString } = require('./dates');
const { feeOwed } = require('./businessRules');
const { AppError } = require('./validation');

const SAFE_MEMBER_COLUMNS = `id, first_name AS "firstName", last_name AS "lastName",
    email, status, suspended_at AS "suspendedAt", join_date AS "joinDate"`;
const SAFE_LIBRARIAN_COLUMNS = `id, username, first_name AS "firstName", last_name AS "lastName"`;

async function suspendLateMembers(today = todayString(), executor = { query }) {
    await executor.query(
        `UPDATE members AS m
            SET status = 'Suspended', suspended_at = $1
        WHERE m.status = 'Active'
            AND EXISTS (
                SELECT 1 FROM loans AS l
                    WHERE l.member_id = m.id
                        AND l.status = 'Active'
                        AND l.expected_return_date < ($1::date - 30)
            )`,
        [today]
    );
}

async function getLoginRow(role, login) {
    if (role === 'member') {
        const result = await query(
            `SELECT ${SAFE_MEMBER_COLUMNS}, password_hash AS "passwordHash"
                FROM members WHERE lower(email) = $1`,
            [login]
        );
      return result.rows[0] || null;
    }
    const result = await query(
        `SELECT ${SAFE_LIBRARIAN_COLUMNS}, password_hash AS "passwordHash"
            FROM librarians WHERE lower(username) = $1`,
        [login]
    );
    return result.rows[0] || null;
}

async function getUserById(role, id) {
    const table = role === 'member' ? 'members' : 'librarians';
    const columns = role === 'member' ? SAFE_MEMBER_COLUMNS : SAFE_LIBRARIAN_COLUMNS;
    const result = await query(`SELECT ${columns} FROM ${table} WHERE id = $1`, [id]);
    return result.rows[0] || null;
}

async function listMembers() {
    await suspendLateMembers();
    const result = await query(`SELECT ${SAFE_MEMBER_COLUMNS} FROM members ORDER BY id`);
    return result.rows;
}

async function updateMemberStatus(memberId, status) {
    if (!['Active', 'Suspended'].includes(status)) {
        throw new AppError(400, 'Status must be Active or Suspended.');
    }
    return withTransaction(async (client) => {
        const memberResult = await client.query('SELECT id, status FROM members WHERE id = $1 FOR UPDATE', [memberId]);
        if (!memberResult.rows[0]) {
            throw new AppError(404, 'Member not found.');
        }

        if (status === 'Suspended') {
            const result = await client.query(
                `UPDATE members SET status = 'Suspended', suspended_at = $2
                    WHERE id = $1 RETURNING ${SAFE_MEMBER_COLUMNS}`,
                [memberId, todayString()]
            );
            return result.rows[0];
        }

        const today = todayString();
        const loanResult = await client.query(
            `SELECT expected_return_date AS "expectedReturnDate",
                    actual_return_date AS "actualReturnDate",
                    fee_status AS "feeStatus"
                FROM loans WHERE member_id = $1`,
            [memberId]
        );
        const unpaid = loanResult.rows.reduce((sum, loan) => sum + feeOwed(loan, today), 0);
        if (unpaid > 0) {
            throw new AppError(400, `Unpaid fees must be paid first ($${unpaid}.00).`);
        }

        const overdueResult = await client.query(
            `SELECT EXISTS (
                SELECT 1 FROM loans
                    WHERE member_id = $1 AND status = 'Active'
                        AND expected_return_date < ($2::date - 30)
            ) AS overdue`,
            [memberId, today]
        );
        if (overdueResult.rows[0].overdue) {
            throw new AppError(400, 'A book is more than 30 days late.');
        }

        const result = await client.query(
            `UPDATE members SET status = 'Active', suspended_at = NULL
                WHERE id = $1 RETURNING ${SAFE_MEMBER_COLUMNS}`,
            [memberId]
        );
        return result.rows[0];
    });
}

module.exports = {
    suspendLateMembers,
    getLoginRow,
    getUserById,
    listMembers,
    updateMemberStatus,
};