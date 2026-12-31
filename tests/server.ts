import http from 'http';
import mongoose from 'mongoose';
import app from '../app.js';

const port = Number(process.env.TEST_PORT);

const start = async () => {
	await mongoose.connect(process.env.MONGODB_URI as string);
	const server = http.createServer(app);
	server.listen(port, '127.0.0.1', () => {
		console.log('TEST_SERVER_READY');
	});
};

start().catch((err) => {
	console.error(err);
	process.exit(1);
});
