const express = require('express');
const requireLogin = require('../middleware/requireLogin');
const requireRole = require('../middleware/requireRole');
const loanService = require('../services/loanService');
const { AppError } = require('../services/validation');

const router = express.Router();

//  The service decides what this user may see
router.get('/', requireLogin, async (req, res) => {
    const { id, role } = req.session.user;
    const loans = await loanService.listLoans(role, id, req.query.status);
    return res.json({ loans });
});

//  Mark a loan as returned (librarian only)
router.put('/:id', requireLogin, requireRole('librarian'), async (req, res) => {
    if (req.body?.status !== 'Returned') {
        throw new AppError(400, "Use status 'Returned'.");
    }

    const loan = await loanService.returnLoan(req.params.id);
    return res.json({ loan });
});

//  Pay the late fee of one of the loans (member only) and 201 means payment created
router.post('/:id/payments', requireLogin, requireRole('member'), async (req, res) => {
    const payment = await loanService.payFee(req.params.id, req.session.user.id);
    return res.status(201).json(payment);
});

module.exports = router;