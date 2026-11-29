const { Pool, types } = require('pg');

// PostgreSQL date is returned as YYYY-MM-DD instead of JS Date
types.setTypeParser(1082, (value) => value);

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

function query(sql, values = []) {
    return pool.query(sql, values);
}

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