//  Builds the database from nothing
//  Run it with: `npm run db:setup` (inside the server folder terminal)

//  Load .env BEFORE db/pool.js is required, because the pool reads DATABASE_URL when it is created
require('dotenv').config({ quiet: true });

const fs = require('fs');
const path = require('path');
const { pool } = require('./pool');
const { seed } = require('./seed');

//  Removes everything this project creates, so the setup can run again on the same database
const DROP_ALL = `
    DROP TABLE IF EXISTS renewal_requests, loans, loan_requests, copies, books, librarians, members CASCADE;
    DROP TYPE IF EXISTS member_status, copy_status, request_status, renewal_status, loan_status, fee_status;
    DROP SEQUENCE IF EXISTS member_seq, librarian_seq, book_seq, request_seq, loan_seq, renewal_seq;
`;

async function setup() {
    const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');

    await pool.query(DROP_ALL);
    await pool.query(schema); // a query with no values can hold many statements
    await seed();

    console.log('Database is ready.');
}

setup()
    .catch((error) => {
        console.error('Database setup failed:', error.message);
        process.exitCode = 1;
    })
    .finally(() => pool.end());