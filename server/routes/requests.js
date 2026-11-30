const express = require('express');
const requireLogin = require('../middleware/requireLogin');
const requireRole = require('../middleware/requireRole');
const requestService = require('../services/requestService');
const memberService = require('../services/memberService');

const router = express.Router();

//  GET /api/requests: the service decides what this user may see
router.get('/', requireLogin, async (req, res) => {
    const { id, role } = req.session.user;
    const requests = await requestService.listRequests(role, id, req.query.status);
    return res.json({ requests });
});

router.post('/', requireLogin, requireRole('member'), async (req, res) => {
    //  Update the suspensions first, so a member who is now 30+ days late cannot request
    await memberService.suspendLateMembers();
    const request = await requestService.createRequest(req.session.user.id, req.body?.bookId);
    return res.status(201).json({ request });
});

//  PUT /api/requests/:id with { status }: any logged-in user. The service checks the role (403 if not allowed)
router.put('/:id', requireLogin, async (req, res) => {
    const result = await requestService.updateRequest(req.params.id, req.body?.status, req.session.user);
    return res.json(result);
});

module.exports = router;