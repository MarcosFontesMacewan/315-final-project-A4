const express = require('express');
const bcrypt = require('bcrypt');
const requireLogin = require('../middleware/requireLogin');
const memberService = require('../services/memberService');
const { AppError } = require('../services/validation');

export const router = express.Router();

// Authenticate the login
router.post('/login', async (req, res) => {
    const { role, email, username, password } = req.body || {};

    if (!['member', 'librarian'].includes(role)) {
        throw new AppError(400, 'Choose a user type.');
    }

    const login = role === 'member' ? email : username;

    if (typeof login !== 'string' || !login.trim() || typeof password !== 'string' || !password) {
        throw new AppError(400, 'Enter your login and password.');
    }

    if (role === 'member') {
        await memberService.suspendLateMembers();
    }

    const row = await memberService.getLoginRow(role, login.trim().toLowerCase());

    if (!row || !(await bcrypt.compare(password, row.passwordHash))) {
        throw new AppError(401, 'Invalid credentials.');
    }

    const { passwordHash, ...safeUser } = row;

    await new Promise((resolve, reject) => {
        req.session.regenerate((error) => (error ? reject(error) : resolve()));
    });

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