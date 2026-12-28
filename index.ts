import http from 'http';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { Server } from 'socket.io';
import app from './app.js';
import connectDB from './config/db.js';
import { env } from './config/env.js';
import User from './models/User.js';
import Conversation from './models/Conversation.js';
import Message from './models/Message.js';

dotenv.config();

const server = http.createServer(app);

const io = new Server(server, {
	cors: {
		origin: process.env.FRONTEND_URL || '*',
		methods: ['GET', 'POST'],
	},
});

// Expose io to REST controllers (e.g. read-receipt broadcasts)
app.locals.io = io;

// Map to track user sockets - userId -> Set of socketIds
const onlineUsers = new Map<string, Set<string>>();

const isConversationParticipant = async (
	conversationId: string,
	userId: string,
): Promise<boolean> => {
	const conv = await Conversation.findById(conversationId).select(
		'participants',
	);
	if (!conv) return false;
	return conv.participants.map((p: any) => p.toString()).includes(userId);
};

// JWT auth on handshake — rejects unauthenticated connections
io.use(async (socket, next) => {
	try {
		let token = socket.handshake.auth?.token as string | undefined;
		if (!token) {
			const authHeader = socket.handshake.headers.authorization;
			if (authHeader?.startsWith('Bearer ')) {
				token = authHeader.slice(7);
			}
		}
		if (!token) {
			return next(new Error('Not authorized'));
		}

		const decoded: any = jwt.verify(token, env.JWT_SECRET);
		const user = await User.findById(decoded.id).select('_id');
		if (!user) {
			return next(new Error('Not authorized'));
		}

		socket.data.userId = user._id.toString();
		next();
	} catch (err) {
		next(new Error('Not authorized'));
	}
});

io.on('connection', (socket) => {
	const userId = socket.data.userId as string;
	console.log('New client connected:', socket.id, 'user:', userId);

	socket.on('join_user', async () => {
		// userId comes from authenticated handshake (socket.data.userId)
		// — any client-supplied userId is ignored.

		// Add socket to user's socket set
		if (!onlineUsers.has(userId)) {
			onlineUsers.set(userId, new Set());
		}
		onlineUsers.get(userId)!.add(socket.id);

		// Only update DB if this is the first connection
		const socketCount = onlineUsers.get(userId)!.size;
		if (socketCount === 1) {
			try {
				await User.findByIdAndUpdate(userId, { status: 'online' });
				io.emit('user_status_changed', { userId, status: 'online' });
			} catch (err) {
				console.error('Error updating status:', err);
			}
		}

		console.log(
			`User ${userId} is online with socket ${socket.id} (total sockets: ${socketCount})`,
		);
	});

	socket.on('join_conversation', async (conversationId) => {
		try {
			if (
				!mongoose.Types.ObjectId.isValid(conversationId) ||
				!(await isConversationParticipant(conversationId, userId))
			) {
				socket.emit('error_msg', { message: 'Not allowed' });
				return;
			}
			socket.join(conversationId);
			console.log(
				`Socket ${socket.id} joined conversation: ${conversationId}`,
			);
		} catch (err) {
			console.error('Error joining conversation:', err);
		}
	});

	socket.on('send_message', async (data) => {
		try {
			const { conversationId, text } = data || {};
			if (!mongoose.Types.ObjectId.isValid(conversationId)) {
				socket.emit('error_msg', {
					message: 'Invalid conversation id',
				});
				return;
			}
			if (typeof text !== 'string' || text.trim().length === 0) {
				socket.emit('error_msg', {
					message: 'Message text is required',
				});
				return;
			}
			if (!(await isConversationParticipant(conversationId, userId))) {
				socket.emit('error_msg', { message: 'Not allowed' });
				return;
			}

			const msg = await Message.create({
				conversationId,
				senderId: userId,
				text: text.trim(),
				status: 'sent',
			});

			await Conversation.findByIdAndUpdate(conversationId, {
				lastMessageTime: msg.createdAt,
			});

			io.to(conversationId).emit('receive_message', {
				conversationId,
				message: msg,
			});
		} catch (err) {
			console.error('Error sending message:', err);
		}
	});

	socket.on('typing', async (data) => {
		try {
			const { conversationId } = data || {};
			if (
				mongoose.Types.ObjectId.isValid(conversationId) &&
				(await isConversationParticipant(conversationId, userId))
			) {
				try {
					await User.findByIdAndUpdate(userId, {
						status: 'typing',
					});
					io.emit('user_status_changed', {
						userId,
						status: 'typing',
					});
				} catch (err) {
					console.error('Error updating typing status:', err);
				}
				socket.to(conversationId).emit('user_typing', {
					conversationId,
					userId,
				});
			}
		} catch (err) {
			console.error('Error in typing handler:', err);
		}
	});

	socket.on('stop_typing', async (data) => {
		try {
			const { conversationId } = data || {};
			if (
				mongoose.Types.ObjectId.isValid(conversationId) &&
				(await isConversationParticipant(conversationId, userId))
			) {
				try {
					await User.findByIdAndUpdate(userId, {
						status: 'online',
					});
					io.emit('user_status_changed', {
						userId,
						status: 'online',
					});
				} catch (err) {
					console.error('Error updating stop typing status:', err);
				}
				socket.to(conversationId).emit('user_stop_typing', {
					conversationId,
					userId,
				});
			}
		} catch (err) {
			console.error('Error in stop_typing handler:', err);
		}
	});

	socket.on('disconnect', async () => {
		if (userId) {
			const userSockets = onlineUsers.get(userId);
			if (userSockets) {
				userSockets.delete(socket.id);

				// Only set offline if this was the last socket
				if (userSockets.size === 0) {
					onlineUsers.delete(userId);
					try {
						await User.findByIdAndUpdate(userId, {
							status: 'offline',
							lastSeen: new Date(),
						});
						io.emit('user_status_changed', {
							userId,
							status: 'offline',
						});
					} catch (err) {
						console.error('Error updating status:', err);
					}
					console.log(
						`User ${userId} went offline (no active sockets)`,
					);
				} else {
					// Still has active sockets, ensure status is online (not typing from disconnected socket)
					try {
						await User.findByIdAndUpdate(userId, {
							status: 'online',
						});
						io.emit('user_status_changed', {
							userId,
							status: 'online',
						});
					} catch (err) {
						console.error('Error updating status:', err);
					}
					console.log(
						`User ${userId} still has ${userSockets.size} active socket(s)`,
					);
				}
			}
			console.log(
				`Socket ${socket.id} disconnected for user ${userId}`,
			);
		}
	});
});

const PORT = env.PORT;

const startServer = async () => {
	try {
		await connectDB();
		server.listen(PORT, () => {
			console.log(
				`Server running in ${env.NODE_ENV} mode on port ${PORT}`,
			);
		});
	} catch (error) {
		console.error('Failed to start server:', error);
		process.exit(1);
	}
};

startServer();
