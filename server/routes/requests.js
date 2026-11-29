const express = require('express');
const requireLogin = require('../middleware/requireLogin');
const requireRole = require('../middleware/requireRole');
const requestService = require('../services/requestService');
const memberService = require('../services/memberService');

const router = express.Router();

router.get('/', requireLogin, async (req, res) => {
    const { id, role } = req.session.user;
    const requests = await requestService.listRequests(role, id, req.query.status);
    return res.json({ requests });
});

router.post('/', requireLogin, requireRole('member'), async (req, res) => {
    await memberService.suspendLateMembers();
    const request = await requestService.createRequest(req.session.user.id, req.body?.bookId);
    return res.status(201).json({ request });
});

router.put('/:id', requireLogin, async (req, res) => {
    const result = await requestService.updateRequest(req.params.id, req.body?.status, req.session.user);
    return res.json(result);
});

module.exports = router;