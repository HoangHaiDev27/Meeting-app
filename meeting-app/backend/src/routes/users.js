const express = require('express');
const mongoose = require('mongoose');
const User = require('../models/User');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

/** Danh sách user trên hệ thống (để mời), không gồm chính mình */
router.get('/', async (req, res) => {
  try {
    const q = (req.query.q || '').toString().trim();
    const me = new mongoose.Types.ObjectId(String(req.userId));
    const filter = { _id: { $ne: me } };
    if (q) {
      filter.email = { $regex: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') };
    }
    const users = await User.find(filter)
      .select('email')
      .sort({ email: 1 })
      .limit(80)
      .lean();

    return res.json({
      users: users.map((u) => ({ id: u._id.toString(), email: u.email })),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Không tải được danh sách user' });
  }
});

module.exports = router;
