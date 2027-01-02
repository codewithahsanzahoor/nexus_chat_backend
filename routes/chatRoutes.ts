import express from 'express';
import { getConversations, getMessages, createConversation, sendMessage, markMessagesRead } from '../controllers/chatController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/conversations', protect, getConversations);
router.get('/messages/:conversationId', protect, getMessages);
router.post('/conversations', protect, createConversation);
router.post('/messages', protect, sendMessage);
router.put('/messages/:conversationId/read', protect, markMessagesRead);

export default router;