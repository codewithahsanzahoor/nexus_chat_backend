import crypto from 'crypto';
import mongoose from 'mongoose';
import { Response, NextFunction } from 'express';
import { GoogleGenAI } from '@google/genai';
import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';
import User from '../models/User.js';
import { AuthRequest } from '../middleware/authMiddleware.js';

const BOT_EMAIL = 'nexus.bot@nexus.chat';
const BOT_NAME = 'Nexus Bot';
const MODEL_NAME = 'gemini-2.0-flash';
const SYSTEM_INSTRUCTION =
  'You are Nexus Bot, a helpful and efficient assistant integrated into the Nexus Chat application. Keep responses concise, friendly, and tech-savvy. Use occasional emojis.';

export const getOrCreateBot = async () => {
  let bot = await User.findOne({ email: BOT_EMAIL });
  if (!bot) {
    bot = await User.create({
      name: BOT_NAME,
      email: BOT_EMAIL,
      password: crypto.randomBytes(32).toString('hex'),
      avatar: 'https://picsum.photos/seed/nexus-bot/200',
      role: 'AI Assistant',
      status: 'online',
      isBot: true,
    });
  }
  return bot;
};

export const chatWithBot = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  const { conversationId, prompt } = req.body;
  try {
    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      res.status(400).json({ message: 'Invalid conversation id' });
      return;
    }
    if (typeof prompt !== 'string' || prompt.trim().length === 0) {
      res.status(400).json({ message: 'Prompt is required' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({ message: 'AI service is not configured' });
      return;
    }

    const conv = await Conversation.findById(conversationId);
    if (!conv) {
      res.status(404).json({ message: 'Conversation not found' });
      return;
    }
    if (!conv.participants.map((p: any) => p.toString()).includes(req.user.id)) {
      res.status(403).json({ message: 'You are not a participant of this conversation' });
      return;
    }

    const bot = await getOrCreateBot();

    const recent = await Message.find({ conversationId: conv._id })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();
    const contents = recent.reverse().map((m: any) => ({
      role: m.senderId.toString() === bot._id.toString() ? 'model' : 'user',
      parts: [{ text: m.text }],
    }));
    const last = contents[contents.length - 1];
    if (!last || last.role !== 'user' || last.parts[0].text !== prompt.trim()) {
      contents.push({ role: 'user', parts: [{ text: prompt.trim() }] });
    }

    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents,
      config: { systemInstruction: SYSTEM_INSTRUCTION },
    });
    const reply = response.text || "I processed that, but I don't have a specific answer.";

    const message = await Message.create({
      conversationId: conv._id,
      senderId: bot._id,
      text: reply,
      status: 'sent',
    });

    await Conversation.findByIdAndUpdate(conv._id, { lastMessageTime: message.createdAt });

    const io = req.app.locals.io;
    if (io) {
      io.to(conversationId).emit('receive_message', { conversationId, message });
    }

    res.status(201).json({ reply, message });
  } catch (error) {
    next(error);
  }
};
