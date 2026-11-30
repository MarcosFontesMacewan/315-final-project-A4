require('dotenv').config({ quiet: true });
const express = require('express');
const session = require('express-session');
const cors = require('cors');
const { pool } = require('./db/pool');
const errorHandler = require('./middleware/errorHandler');

const app = express();
const PORT = Number(process.env.PORT) || 3001;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

//  Stop early with a clear message when the .env file is not set up
if (!process.env.SESSION_SECRET) {
    throw new Error('SESSION_SECRET is required. Copy .env.example to .env and set a secret.');
}
if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required. Copy .env.example to .env and configure PostgreSQL.');
}

if (process.env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
}

// Middlewares must follow this order: CORS, JSON body, session, routes, error handler
app.use(cors({ origin: CLIENT_ORIGIN, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(session({
    name: 'connect.sid',
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 8 * 60 * 60 * 1000,
    },
}));

app.get('/api/health', (req, res) => res.json({ message: 'API is running' }));
app.use('/api', require('./routes/auth'));
// TODO: turn each line on when its route file exists (require() crashes on a missing file)
app.use('/api/members', require('./routes/members'));
app.use('/api/books', require('./routes/books'));
app.use('/api/copies', require('./routes/copies'));
app.use('/api/requests', require('./routes/requests'));
app.use('/api/loans', require('./routes/loans'));
// app.use('/api/renewals', require('./routes/renewals'));

app.use((req, res) => res.status(404).json({ error: 'Route not found.' }));
app.use(errorHandler);

//  Start the server
const server = app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});

//  Press Ctrl+C in terminal to stop taking requests, then close the database connections
async function shutdown() {
    server.close(async () => {
        await pool.end();
        process.exit(0);
    });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);