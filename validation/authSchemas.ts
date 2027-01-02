import { z } from 'zod';

export const registerSchema = z.object({
	name: z.string().trim().min(2).max(60),
	email: z.string().trim().email(),
	password: z.string().min(6),
});

export const loginSchema = z.object({
	email: z.string().trim().email(),
	password: z.string().min(1),
});

export const updateProfileSchema = z
	.object({
		name: z.string().trim().min(2).max(60).optional(),
		avatar: z.string().url().optional(),
	})
	.refine((data) => data.name !== undefined || data.avatar !== undefined, {
		message: 'At least one field is required',
	});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
