import { Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';
import User from '../models/User.js';
import { AuthRequest } from '../middleware/authMiddleware.js';
import { createConversationSchema, sendMessageSchema, conversationIdParamSchema } from '../validation/chatSchemas.js';

export const getConversations = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const conversations = await Conversation.find({
      participants: req.user.id
    }).populate('participants', '-password').sort({ lastMessageTime: -1 });

    res.json(conversations);
  } catch (error) {
    next(error);
  }
};

export const getMessages = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  const paramParsed = conversationIdParamSchema.safeParse(req.params);
  if (!paramParsed.success) {
    res.status(400).json({ message: 'Validation failed', issues: paramParsed.error.issues });
    return;
  }
  const conversationId = paramParsed.data.conversationId;
  try {
    const conv = await Conversation.findById(conversationId);
    if (!conv) {
      res.status(404).json({ message: 'Conversation not found' });
      return;
    }
    if (!conv.participants.map((p: any) => p.toString()).includes(req.user.id)) {
      res.status(403).json({ message: 'You are not a participant of this conversation' });
      return;
    }

    const messages = await Message.find({
      conversationId: conv._id
    }).sort({ createdAt: 1 });

    res.json(messages);
  } catch (error) {
    next(error);
  }
};

export const createConversation = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  const parsed = createConversationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Validation failed', issues: parsed.error.issues });
    return;
  }
  const { participants, type, groupName } = parsed.data;
  try {
    if (!Array.isArray(participants)) {
      res.status(400).json({ message: 'Participants must be an array of user ids' });
      return;
    }

    const selfId = new mongoose.Types.ObjectId(req.user.id);
    const otherIds = [...new Set(
      participants
        .filter((p: any) => mongoose.Types.ObjectId.isValid(p))
        .map((p: any) => new mongoose.Types.ObjectId(p).toString())
    )].filter((id: string) => id !== req.user.id);

    if (type === 'direct') {
      if (otherIds.length !== 1) {
        res.status(400).json({ message: 'Direct conversations require exactly one other participant' });
        return;
      }

      // Return existing direct conversation if one already exists
      const existing = await Conversation.findOne({
        type: 'direct',
        participants: { $all: [selfId, otherIds[0]], $size: 2 }
      }).populate('participants', '-password');
      if (existing) {
        res.status(200).json(existing);
        return;
      }
    } else {
      if (typeof groupName !== 'string' || groupName.trim().length === 0) {
        res.status(400).json({ message: 'Group name is required' });
        return;
      }
      if (otherIds.length < 1) {
        res.status(400).json({ message: 'Group conversations require at least one other participant' });
        return;
      }
    }

    const allIds = [selfId, ...otherIds.map((id: string) => new mongoose.Types.ObjectId(id))];
    const users = await User.find({ _id: { $in: allIds } }).select('_id');
    if (users.length !== allIds.length) {
      res.status(400).json({ message: 'Some participants do not exist' });
      return;
    }

    const conversation = new Conversation({
      participants: allIds,
      type,
      groupName: type === 'group' && typeof groupName === 'string' ? groupName.trim() : undefined
    });
    await conversation.save();

    const created = await Conversation.findById(conversation._id).populate('participants', '-password');
    res.status(201).json(created);
  } catch (error) {
    next(error);
  }
};

export const sendMessage = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  const parsed = sendMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Validation failed', issues: parsed.error.issues });
    return;
  }
  const { conversationId, text } = parsed.data;
  try {
    const conv = await Conversation.findById(conversationId);
    if (!conv) {
      res.status(404).json({ message: 'Conversation not found' });
      return;
    }
    if (!conv.participants.map((p: any) => p.toString()).includes(req.user.id)) {
      res.status(403).json({ message: 'You are not a participant of this conversation' });
      return;
    }

    const message = new Message({
      conversationId: conv._id,
      senderId: req.user.id,
      text: text.trim(),
      status: 'sent'
    });
    const savedMessage = await message.save();

    // Update conversation's lastMessageTime
    await Conversation.findByIdAndUpdate(conv._id, { lastMessageTime: savedMessage.createdAt });

    // Broadcast over socket so participants get it in realtime
    const io = req.app.locals.io;
    if (io) {
      io.to(conversationId).emit('receive_message', {
        conversationId,
        message: savedMessage,
      });
    }

    res.status(201).json(savedMessage);
  } catch (error) {
    next(error);
  }
};

export const markMessagesRead = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  const paramParsed = conversationIdParamSchema.safeParse(req.params);
  if (!paramParsed.success) {
    res.status(400).json({ message: 'Validation failed', issues: paramParsed.error.issues });
    return;
  }
  const conversationId = paramParsed.data.conversationId;
  try {
    const conv = await Conversation.findById(conversationId);
    if (!conv) {
      res.status(404).json({ message: 'Conversation not found' });
      return;
    }
    if (!conv.participants.map((p: any) => p.toString()).includes(req.user.id)) {
      res.status(403).json({ message: 'You are not a participant of this conversation' });
      return;
    }

    const result = await Message.updateMany(
      {
        conversationId: conv._id,
        senderId: { $ne: req.user.id },
        status: { $ne: 'read' }
      },
      { status: 'read' }
    );

    const io = req.app.locals.io;
    if (io) {
      io.to(conversationId).emit('messages_read', {
        conversationId,
        userId: req.user.id,
      });
    }

    res.json({ updated: result.modifiedCount });
  } catch (error) {
    next(error);
  }
};
