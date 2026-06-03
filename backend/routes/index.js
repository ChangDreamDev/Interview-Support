const express = require('express');
const router = express.Router();
const interviewsRouter = require('./interviews');

// Health check
router.get('/health', (req, res) => {
  res.json({ success: true, message: 'Server is running' });
});

// API routes
router.use('/interviews', interviewsRouter);

module.exports = router;

