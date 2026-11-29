const { Pool, types } = require('pg');

// PostgreSQL date is returned as YYYY-MM-DD instead of JS Date
types.setTypeParser(1082, (value) => value);

//  One shared pool of database connections
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Run one query and always pass the values as an array ($1, $2, ...) as well as never join them into the SQL text
function query(sql, values = []) {
    return pool.query(sql, values);
}

// Run several queries as one block
// If one thing throws, then everything is rolled back
async function withTransaction(work) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await work(client);
        await client.query('COMMIT');
        return result;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

module.exports = { pool, query, withTransaction };