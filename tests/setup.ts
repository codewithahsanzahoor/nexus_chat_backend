import { MongoMemoryServer } from 'mongodb-memory-server';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

let mongod: MongoMemoryServer;
let serverProc: ReturnType<typeof spawn>;

beforeAll(async () => {
	mongod = await MongoMemoryServer.create();
	const port = 20000 + Math.floor(Math.random() * 20000);
	const baseUrl = `http://127.0.0.1:${port}`;
	process.env.NEXUS_TEST_URL = baseUrl;

	serverProc = spawn(
		path.join(root, 'node_modules', '.bin', 'tsx'),
		[path.join(root, 'tests', 'server.ts')],
		{
			cwd: root,
			env: {
				...process.env,
				NODE_ENV: 'test',
				JWT_SECRET: 'test-jwt-secret',
				MONGODB_URI: mongod.getUri('nexus-chat-test'),
				TEST_PORT: String(port),
				FRONTEND_URL: 'http://localhost:3000',
			},
			stdio: ['ignore', 'pipe', 'pipe'],
		},
	);
	serverProc.stderr?.on('data', (d) => process.stderr.write(d));
	serverProc.stdout?.on('data', (d) => process.stdout.write(d));

	const deadline = Date.now() + 60000;
	for (;;) {
		try {
			const res = await fetch(`${baseUrl}/api/health`);
			if (res.ok) break;
		} catch {
			// not up yet
		}
		if (Date.now() > deadline) {
			throw new Error('Test server did not start in time');
		}
		await new Promise((r) => setTimeout(r, 300));
	}
}, 120000);

afterAll(async () => {
	serverProc?.kill('SIGTERM');
	await mongod?.stop();
});
