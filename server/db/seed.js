//  Initial data from mockData.js
const bcrypt = require('bcrypt');
const { withTransaction } = require('./pool');
const { todayString, addDays, timestampDaysAgo } = require('../services/dates');

//  Each row below follows the column order of its table
const members = [
    ['M001', 'Jane', 'Doe', 'doe123@example.com', 'password', 'Active', null, '2026-10-31'],
    ['M002', 'Sam', 'Smith', 'sam@example.com', 'password', 'Suspended', '2026-11-01', '2026-09-01'],
    ['M003', 'Will', 'Sonslade', 'slade@example.com', 'password', 'Active', null, '2026-11-15'],
    ['M004', 'Raven', 'Roth', 'roth@example.com', 'password', 'Active', null, '2026-11-13'],
];

const librarians = [
    ['L001', 'jdoe', 'admin', 'John', 'Doe'],
];

const books = [
    ['B001', '9780441172719', 'Dune', 'Frank Herbert', 'Science Fiction', 'English', '1965-08-01', 'https://covers.openlibrary.org/b/isbn/9780441172719-M.jpg'],
    ['B002', '9780061120084', 'To Kill a Mockingbird', 'Harper Lee', 'Classic', 'English', '1960-07-11', 'https://covers.openlibrary.org/b/isbn/9780061120084-M.jpg'],
    ['B003', '9780451524935', '1984', 'George Orwell', 'Dystopian', 'English', '1949-06-08', 'https://covers.openlibrary.org/b/isbn/9780451524935-M.jpg'],
    ['B004', '9780547928227', 'The Hobbit', 'J. R. R. Tolkien', 'Fantasy', 'English', '1937-09-21', 'https://covers.openlibrary.org/b/isbn/9780547928227-M.jpg'],
    ['B005', '9780141439518', 'Pride and Prejudice', 'Jane Austen', 'Classic', 'English', '1813-01-28', 'https://covers.openlibrary.org/b/isbn/9780141439518-M.jpg'],
    ['B006', '9780062315007', 'The Alchemist', 'Paulo Coelho', 'Fantasy', 'English', '1993-01-01', 'https://covers.openlibrary.org/b/isbn/9780062315007-M.jpg'],
    ['B007', '9782070612758', 'Le Petit Prince', 'Antoine de Saint-Exupéry', 'Fiction', 'French', '1943-04-01', 'https://covers.openlibrary.org/b/isbn/9782070612758-M.jpg'],
    ['B008', '9780062316110', 'Sapiens', 'Yuval Noah Harari', 'Non-Fiction', 'English', '2014-01-01', 'https://covers.openlibrary.org/b/isbn/9780062316110-M.jpg'],
    ['B009', '9780307474728', 'Cien anos de soledad', 'Gabriel José García Márquez', 'Fiction', 'Spanish', '1970-01-01', 'https://covers.openlibrary.org/b/isbn/9780307474728-M.jpg'],
    ['B010', '9780316595001', 'The Wolves of War', 'John Gwynne', 'Fantasy', 'English', null, null], // Fake this as new release, thus null for the date, and since it is new, so null for cover
];

const copies = [
    ['C001001', 'B001', 'Available'], ['C001002', 'B001', 'OnLoan'],
    ['C002001', 'B002', 'Available'], ['C003001', 'B003', 'Unavailable'],
    ['C004001', 'B004', 'OnLoan'], ['C005001', 'B005', 'OnLoan'], ['C005002', 'B005', 'Available'],
    ['C006001', 'B006', 'Available'], ['C006002', 'B006', 'Available'],
    ['C007001', 'B007', 'OnLoan'], ['C008001', 'B008', 'OnLoan'], ['C008002', 'B008', 'Available'],
    ['C009001', 'B009', 'OnLoan'], ['C010002', 'B010', 'Available'],
];

//  Wipes the tables and fills them with the sample data
async function seed() {
    const today = todayString();
    const memberHashes = await Promise.all(members.map((row) => bcrypt.hash(row[4], 10)));
    const librarianHashes = await Promise.all(librarians.map((row) => bcrypt.hash(row[2], 10)));

    await withTransaction(async (client) => {
        // Empty all tables first, so running the setup twice gives the same data
        await client.query(`TRUNCATE TABLE renewal_requests, loans, loan_requests, copies, books, librarians, members RESTART IDENTITY CASCADE`);

        for (let index = 0; index < members.length; index += 1) {
        const row = members[index];
        await client.query(
            `INSERT INTO members (id, first_name, last_name, email, password_hash, status, suspended_at, join_date)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [row[0], row[1], row[2], row[3], memberHashes[index], row[5], row[6], row[7]]
        );
        }

        for (let index = 0; index < librarians.length; index += 1) {
        const row = librarians[index];
        await client.query(
            `INSERT INTO librarians (id, username, password_hash, first_name, last_name)
            VALUES ($1, $2, $3, $4, $5)`,
            [row[0], row[1], librarianHashes[index], row[3], row[4]]
        );
        }

        for (const row of books) {
        const publishDate = row[0] === 'B010' ? addDays(today, -12) : row[6];
        await client.query(
            `INSERT INTO books (id, isbn, title, author, genre, language, publish_date, cover_url)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [row[0], row[1], row[2], row[3], row[4], row[5], publishDate, row[7]]
        );
        }

        for (const row of copies) {
        await client.query('INSERT INTO copies (id, book_id, status) VALUES ($1, $2, $3)', row);
        }

        // Loan requests, loans and renewals use "days ago" dates, so there are always
        // overdue loans and loans that are not late yet
        const requestRows = [
        ['R0001', 'M001', 'B001', timestampDaysAgo(28), 'Approved', 'L001', timestampDaysAgo(28)],
        ['R0002', 'M001', 'B004', timestampDaysAgo(27), 'Approved', 'L001', timestampDaysAgo(26)],
        ['R0003', 'M004', 'B005', timestampDaysAgo(15), 'Approved', 'L001', timestampDaysAgo(14)],
        ['R0004', 'M003', 'B007', timestampDaysAgo(14), 'Approved', 'L001', timestampDaysAgo(13)],
        ['R0005', 'M001', 'B008', timestampDaysAgo(24), 'Approved', 'L001', timestampDaysAgo(23)],
        ];
        for (const row of requestRows) {
        await client.query(
            `INSERT INTO loan_requests (id, member_id, book_id, requested_at, status, decided_by, decided_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            row
        );
        }

        const loanRows = [
        ['LN0001', 'M001', 'C001002', 'R0001', addDays(today, -39), addDays(today, -18)],
        ['LN0002', 'M001', 'C004001', 'R0002', addDays(today, -26), addDays(today, -5)],
        ['LN0003', 'M004', 'C005001', 'R0003', addDays(today, -14), addDays(today, 7)],
        ['LN0004', 'M003', 'C007001', 'R0004', addDays(today, -13), addDays(today, 8)],
        ['LN0005', 'M001', 'C008001', 'R0005', addDays(today, -23), addDays(today, -2)],
        ];
        for (const row of loanRows) {
        await client.query(
            `INSERT INTO loans (id, member_id, copy_id, request_id, loan_date, expected_return_date,
                                actual_return_date, renew_count, late_fee, fee_status, fee_paid_date, status)
            VALUES ($1, $2, $3, $4, $5, $6, NULL, 0, 0, 'None', NULL, 'Active')`,
            row
        );
        }

        const renewalRows = [
        ['RN0001', 'LN0002', timestampDaysAgo(13), 'Pending', null, null, addDays(addDays(today, -5), 14)],
        ['RN0002', 'LN0003', timestampDaysAgo(12), 'Pending', null, null, addDays(addDays(today, 7), 14)],
        ['RN0003', 'LN0005', timestampDaysAgo(16), 'Denied', 'L001', timestampDaysAgo(16), addDays(addDays(today, -2), 14)],
        ];
        for (const row of renewalRows) {
        await client.query(
            `INSERT INTO renewal_requests (id, loan_id, requested_at, status, decided_by, decided_at, new_return_date)
            VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            row
        );
        }

        await client.query("SELECT setval('member_seq', 4, true)");
        await client.query("SELECT setval('librarian_seq', 1, true)");
        await client.query("SELECT setval('book_seq', 10, true)");
        await client.query("SELECT setval('request_seq', 5, true)");
        await client.query("SELECT setval('loan_seq', 5, true)");
        // Move each id counter past the sample ids, so new rows get B011, R0006, and so on
        await client.query("SELECT setval('renewal_seq', 3, true)");
    });
}

module.exports = { seed };