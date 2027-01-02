import express from 'express';

import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';

import authRoutes from './routes/authRoutes.js';

import chatRoutes from './routes/chatRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import { errorHandler } from './middleware/errorHandler.js';
import 'dotenv/config';

const app = express();

const authLimiter = rateLimit({
	windowMs: 15 * 60 * 1000,
	limit: 20,
	standardHeaders: true,
	legacyHeaders: false,
	message: { message: 'Too many requests, please try again later' },
});

const apiLimiter = rateLimit({
	windowMs: 15 * 60 * 1000,
	limit: 300,
	standardHeaders: true,
	legacyHeaders: false,
	message: { message: 'Too many requests, please try again later' },
});

app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:3000', credentials: true }));

app.use(helmet());

app.use(express.json());

app.use('/api/auth', authLimiter, authRoutes);

app.use('/api', apiLimiter);

app.use('/api/chat', chatRoutes);

app.use('/api/ai', aiRoutes);

app.get('/api/health', (req, res) => {

  res.status(200).json({ status: 'ok' });

});

app.use(errorHandler);

export default app;
