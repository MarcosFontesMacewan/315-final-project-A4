const express = require('express');
const bcrypt = require('bcrypt');
const { query } = require('../db/pool');
const requireLogin = require('../middleware/requireLogin');
const memberService = require('../services/memberService');
const { AppError } = require('../services/validation');

const router = express.Router();

// Authenticate the login
router.post('/login', async (req, res) => {
    const { role, email, username, password } = req.body || {};

    if (!['member', 'librarian'].includes(role)) {
        throw new AppError(400, 'Choose a user type.');
    }

    // Members log in with their email, librarians with their username
    const login = role === 'member' ? email : username;

    if (typeof login !== 'string' || !login.trim() || typeof password !== 'string' || !password) {
        throw new AppError(400, 'Enter your login and password.');
    }

    // Suspend members who are more than 30 days late before they get in
    if (role === 'member') {
        await memberService.suspendLateMembers();
    }

    const row = await memberService.getLoginRow(role, login.trim().toLowerCase());

    // Send 401 message for an unknown user and a wrong password so nobody can guess emails
    if (!row || !(await bcrypt.compare(password, row.passwordHash))) {
        throw new AppError(401, 'Invalid credentials.');
    }

    const { passwordHash, ...safeUser } = row;

    // New session id after login (stops session fixation)
    await new Promise((resolve, reject) => {
        req.session.regenerate((error) => (error ? reject(error) : resolve()));
    });

    // The session only keeps the id and role and loads other data when needed
    req.session.user = { id: safeUser.id, role };
    return res.json({ user: { role, ...safeUser } });
});

// Logout
router.post('/logout', requireLogin, async (req, res) => {
    await new Promise((resolve, reject) => {
        req.session.destroy((error) => (error ? reject(error) : resolve()));
    });

    res.clearCookie('connect.sid', { httpOnly: true, sameSite: 'lax' });
    return res.json({ message: 'Logged out.' });
});

// Load the user again from the table
router.get('/me', requireLogin, async (req, res) => {
    const { id, role } = req.session.user;
    const user = await memberService.getUserById(role, id);

    if (!user) {
        throw new AppError(401, 'Your session is no longer valid. Please log in again.');
    }
    return res.json({ user: { role, ...user } });
});

//  POST /api/register: creates a member account and logs the new member in
//  The checks throw AppError, so the error handler answers { error } like every other route
router.post('/register', async (req, res) => {
  const { firstName, lastName, email, password } = req.body || {};

  //  Check every field before touching the database (400 with a clear message)
  if (typeof firstName !== 'string' || !firstName.trim() || typeof lastName !== 'string' || !lastName.trim()) {
      throw new AppError(400, 'Enter your first and last name.');
  }

  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new AppError(400, 'Enter a valid email address.');
  }

  if (typeof password !== 'string' || password.length < 6) {
      throw new AppError(400, 'Password must be at least 6 characters.');
  }

  //  Emails are saved in lower case, so "Ann@x.com" and "ann@x.com" are the same account
  const taken = await query('SELECT 1 FROM members WHERE lower(email) = $1', [cleanEmail]);
  if (taken.rows.length > 0) {
      throw new AppError(400, 'Email is already registered.');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const created = await query(
      `INSERT INTO members (first_name, last_name, email, password_hash)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [firstName.trim(), lastName.trim(), cleanEmail, passwordHash]
  );

  //  New session id, then keep only the id and the role (same as login)
  await new Promise((resolve, reject) => {
      req.session.regenerate((error) => (error ? reject(error) : resolve()));
  });
  req.session.user = { id: created.rows[0].id, role: 'member' };

  //  Answer with the same user shape as login
  const user = await memberService.getUserById('member', created.rows[0].id);
  return res.status(201).json({ user: { role: 'member', ...user } });
});

module.exports = router;