import 'dotenv/config';

const requireEnv = (name: string): string => {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT) || 5000,
  MONGODB_URI:
    process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/nexus-chat',
  JWT_SECRET: requireEnv('JWT_SECRET'),
  FRONTEND_URL: process.env.FRONTEND_URL || 'http://localhost:3000',
} as const;
