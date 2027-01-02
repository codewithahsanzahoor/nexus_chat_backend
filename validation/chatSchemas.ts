import { z } from 'zod';
import mongoose from 'mongoose';

const objectIdString = z
	.string()
	.refine((v) => mongoose.Types.ObjectId.isValid(v), {
		message: 'Invalid id',
	});

export const createConversationSchema = z.object({
	type: z.enum(['direct', 'group']).default('direct'),
	participants: z.array(z.string()),
	groupName: z.string().optional(),
});

export const sendMessageSchema = z.object({
	conversationId: objectIdString,
	text: z.string().trim().min(1, 'Message text is required'),
});

export const conversationIdParamSchema = z.object({
	conversationId: objectIdString,
});

export type CreateConversationInput = z.infer<typeof createConversationSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
