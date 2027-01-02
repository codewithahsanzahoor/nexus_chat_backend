import { describe, it, expect } from 'vitest';
import request from 'supertest';

const api = () => request(process.env.NEXUS_TEST_URL as string);

const uniqueEmail = () => `user${Date.now()}${Math.floor(Math.random() * 1000)}@test.com`;

describe('Auth API', () => {
	it('registers a new user and returns a token', async () => {
		const res = await api()
			.post('/api/auth/register')
			.send({ name: 'Test User', email: uniqueEmail(), password: 'secret123' });
		expect(res.status).toBe(201);
		expect(res.body.token).toBeTruthy();
		expect(res.body.email).toContain('@test.com');
		expect(res.body.password).toBeUndefined();
	});

	it('rejects duplicate email registration', async () => {
		const email = uniqueEmail();
		await api()
			.post('/api/auth/register')
			.send({ name: 'First', email, password: 'secret123' });
		const res = await api()
			.post('/api/auth/register')
			.send({ name: 'Second', email, password: 'secret123' });
		expect(res.status).toBe(400);
		expect(res.body.message).toBe('User already exists');
	});

	it('rejects invalid email with validation issues', async () => {
		const res = await api()
			.post('/api/auth/register')
			.send({ name: 'Bad Email', email: 'not-an-email', password: 'secret123' });
		expect(res.status).toBe(400);
		expect(res.body.issues).toBeInstanceOf(Array);
	});

	it('rejects short password', async () => {
		const res = await api()
			.post('/api/auth/register')
			.send({ name: 'Short Pw', email: uniqueEmail(), password: '123' });
		expect(res.status).toBe(400);
		expect(res.body.issues).toBeInstanceOf(Array);
	});

	it('logs in with valid credentials', async () => {
		const email = uniqueEmail();
		await api()
			.post('/api/auth/register')
			.send({ name: 'Login User', email, password: 'secret123' });
		const res = await api()
			.post('/api/auth/login')
			.send({ email, password: 'secret123' });
		expect(res.status).toBe(200);
		expect(res.body.token).toBeTruthy();
	});

	it('rejects login with wrong password', async () => {
		const email = uniqueEmail();
		await api()
			.post('/api/auth/register')
			.send({ name: 'Wrong Pw', email, password: 'secret123' });
		const res = await api()
			.post('/api/auth/login')
			.send({ email, password: 'wrongpassword' });
		expect(res.status).toBe(401);
	});

	it('rejects login with malformed email', async () => {
		const res = await api()
			.post('/api/auth/login')
			.send({ email: 'nope', password: 'secret123' });
		expect(res.status).toBe(400);
		expect(res.body.issues).toBeInstanceOf(Array);
	});
});
