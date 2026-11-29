const express = require('express');
const requireLogin = require('../middleware/requireLogin');
const requireRole = require('../middleware/requireRole');
const memberService = require('../services/memberService');

const router = express.Router();

//  GET /api/members: list all members (librarian only)
router.get('/', requireLogin, requireRole('librarian'), async (req, res) => {
    const members = await memberService.listMembers();
    return res.json({ members });
});

//  PUT /api/members/:id with { status }: suspend or lift a suspension (librarian only)
router.put('/:id', requireLogin, requireRole('librarian'), async (req, res) => {
    const member = await memberService.updateMemberStatus(req.params.id, req.body?.status);
    return res.json({ member });
});

module.exports = router;