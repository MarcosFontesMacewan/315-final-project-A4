const express = require('express');
const requireLogin = require('../middleware/requireLogin');
const requireRole = require('../middleware/requireRole');
const memberService = require('../services/memberService');

export const router = express.Router();

router.get('/', requireLogin, requireRole('librarian'), async (req, res) => {
    const members = await memberService.listMembers();
    return res.json({ members });
});

router.put('/:id', requireLogin, requireRole('librarian'), async (req, res) => {
    const member = await memberService.updateMemberStatus(req.params.id, req.body?.status);
    return res.json({ member });
});