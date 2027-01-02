import express from 'express';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { chatWithBot } from '../controllers/aiController.js';
import { protect } from '../middleware/authMiddleware.js';
import { AuthRequest } from '../middleware/authMiddleware.js';

const router = express.Router();

// Per-user limit on AI calls so a single account can't exhaust the Gemini quota.
// Keyed by authenticated user id (protect runs first), falls back to IP.
const aiLimiter = rateLimit({
	windowMs: 60 * 60 * 1000,
	limit: Number(process.env.AI_RATE_LIMIT) || 30,
	keyGenerator: (req) =>
		(req as AuthRequest).user?.id || ipKeyGenerator(req.ip || ''),
	standardHeaders: true,
	legacyHeaders: false,
	message: { message: 'AI message limit reached. Please try again later.' },
});

router.post('/chat', protect, aiLimiter, chatWithBot);

export default router;
