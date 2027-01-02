import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';

const api = () => request(process.env.NEXUS_TEST_URL as string);

const uniqueEmail = () => `chat${Date.now()}${Math.floor(Math.random() * 1000)}@test.com`;

const register = async (name: string) => {
	const res = await api()
		.post('/api/auth/register')
		.send({ name, email: uniqueEmail(), password: 'secret123' });
	expect(res.status).toBe(201);
	return res.body as { _id: string; token: string };
};

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('Chat API', () => {
	let userA: { _id: string; token: string };
	let userB: { _id: string; token: string };
	let userC: { _id: string; token: string };
	let conversationId: string;

	beforeAll(async () => {
		userA = await register('User A');
		userB = await register('User B');
		userC = await register('User C');
	});

	it('requires auth for conversations list', async () => {
		const res = await api().get('/api/chat/conversations');
		expect(res.status).toBe(401);
	});

	it('creates a direct conversation', async () => {
		const res = await api()
			.post('/api/chat/conversations')
			.set(auth(userA.token))
			.send({ type: 'direct', participants: [userB._id] });
		expect(res.status).toBe(201);
		expect(res.body._id).toBeTruthy();
		conversationId = res.body._id;
	});

	it('rejects invalid conversation payload', async () => {
		const res = await api()
			.post('/api/chat/conversations')
			.set(auth(userA.token))
			.send({ type: 'bogus', participants: 'nope' });
		expect(res.status).toBe(400);
		expect(res.body.issues).toBeInstanceOf(Array);
	});

	it('sends a message to a conversation', async () => {
		const res = await api()
			.post('/api/chat/messages')
			.set(auth(userA.token))
			.send({ conversationId, text: 'Hello there' });
		expect(res.status).toBe(201);
		expect(res.body.text).toBe('Hello there');
		expect(res.body.status).toBe('sent');
	});

	it('rejects empty message text', async () => {
		const res = await api()
			.post('/api/chat/messages')
			.set(auth(userA.token))
			.send({ conversationId, text: '   ' });
		expect(res.status).toBe(400);
		expect(res.body.issues).toBeInstanceOf(Array);
	});

	it('rejects message from non-participant', async () => {
		const res = await api()
			.post('/api/chat/messages')
			.set(auth(userC.token))
			.send({ conversationId, text: 'intruder' });
		expect(res.status).toBe(403);
	});

	it('returns messages for participants', async () => {
		const res = await api()
			.get(`/api/chat/messages/${conversationId}`)
			.set(auth(userB.token));
		expect(res.status).toBe(200);
		expect(Array.isArray(res.body)).toBe(true);
		expect(res.body.length).toBeGreaterThan(0);
	});

	it('rejects messages endpoint for non-participant', async () => {
		const res = await api()
			.get(`/api/chat/messages/${conversationId}`)
			.set(auth(userC.token));
		expect(res.status).toBe(403);
	});
});
