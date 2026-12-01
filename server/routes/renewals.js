const express = require('express');
const requireLogin = require('../middleware/requireLogin');
const requireRole = require('../middleware/requireRole');
const renewalService = require('../services/renewalService');

const router = express.Router();

router.get('/', requireLogin, async (req, res) => {
    const { id, role } = req.session.user;
    const renewals = await renewalService.listRenewals(role, id, req.query.status);
    return res.json({ renewals });
});

router.post('/', requireLogin, requireRole('member'), async (req, res) => {
    const renewal = await renewalService.createRenewal(
        req.session.user.id,
        req.body?.loanId,
        Number(req.body?.extraDays)
    );
    
    return res.status(201).json({ renewal });
});

router.put('/:id', requireLogin, requireRole('librarian'), async (req, res) => {
    const renewal = await renewalService.updateRenewal(req.params.id, req.body?.status, req.session.user.id);
    return res.json({ renewal });
});

module.exports = router;