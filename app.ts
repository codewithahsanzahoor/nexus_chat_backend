import express from 'express';

import cors from 'cors';

import authRoutes from './routes/authRoutes.js';

import chatRoutes from './routes/chatRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import { errorHandler } from './middleware/errorHandler.js';
import 'dotenv/config';

const app = express();



app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:3000', credentials: true }));

app.use(express.json());



app.use('/api/auth', authRoutes);

app.use('/api/chat', chatRoutes);

app.use('/api/ai', aiRoutes);



app.get('/api/health', (req, res) => {

  res.status(200).json({ status: 'ok' });

});

app.use(errorHandler);



export default app;
