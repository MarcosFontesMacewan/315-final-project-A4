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

// Register a new member

router.post('/register', async (req, res) => {
  const { firstName, lastName, email, password } = req.body;

  try {
    // Check if email exists
    const userCheck = await query('SELECT id FROM members WHERE email = $1', [email]);
    if (userCheck.rows.length > 0) {
      return res.status(400).json({ reason: 'Email is already registered' });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Insert into DB 
    const result = await query(
      `INSERT INTO members (first_name, last_name, email, password_hash) 
       VALUES ($1, $2, $3, $4) 
       RETURNING id, first_name, last_name, email, status`,
      [firstName, lastName, email, passwordHash]
    );

    const newUser = result.rows[0];

    // Log them in immediately by setting the session
    // (Adapt this depending on how your login route sets the session)
    req.session.user = { role: 'member', ...newUser };
    
    res.status(201).json({ user: { role: 'member', ...newUser } });

  } catch (err) {
    console.error(err);
    res.status(500).json({ reason: 'Server error during registration' });
  }
});


module.exports = router;