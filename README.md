# Nexus Chat — Backend

Real-time chat API and WebSocket server powering **Nexus Chat**, a full-stack messaging application with direct chats, group conversations, read receipts, typing indicators, and an AI assistant (Nexus Bot) powered by Google Gemini.

## Features

- **Authentication** — JWT-based auth with bcrypt password hashing, email validation, and rate-limited auth endpoints
- **Real-time messaging** — Socket.IO with JWT handshake authentication, per-conversation rooms, and server-authoritative message persistence
- **Authorization** — Every REST endpoint and socket event enforces conversation membership; non-participants get `403`
- **Read receipts** — `sent` / `delivered` / `read` message statuses with live `messages_read` broadcasts
- **Typing indicators** — Debounced `typing` / `stop_typing` events, membership-validated, auto-cleared on disconnect
- **Presence** — Online/offline status tracking that handles multiple sockets per user and `lastSeen` timestamps
- **Nexus Bot** — Server-side Gemini proxy (`POST /api/ai/chat`) so the API key never reaches the client; bot replies are persisted as real messages
- **Security hardening** — Helmet, CORS allowlist, `express-rate-limit`, Zod input validation, centralized error handler, `select: false` on passwords, MongoDB indexes
- **Scalability** — Optional Redis adapter for Socket.IO multi-instance deployments, graceful shutdown on SIGTERM/SIGINT
- **Dockerized** — Multi-stage non-root Dockerfile with `npm ci`

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js + TypeScript (ESM) |
| Framework | Express 4 |
| Database | MongoDB via Mongoose 8 |
| Realtime | Socket.IO 4 (+ optional Redis adapter) |
| Auth | JWT + bcrypt |
| Validation | Zod |
| AI | `@google/genai` (Gemini 2.0 Flash) |
| Security | Helmet, express-rate-limit, CORS |
| Testing | Vitest + Supertest + mongodb-memory-server |

## API Reference

All endpoints (except register/login) require `Authorization: Bearer <token>`.

### Auth — `/api/auth`

| Method | Endpoint | Description |
|---|---|---|
| POST | `/register` | Create account → `{ user, token }` |
| POST | `/login` | Login → `{ user, token }` |
| GET | `/users` | List users (`?online=true` to filter); includes Nexus Bot |
| PUT | `/update-profile` | Update name/avatar (name 2–60 chars, avatar must be http URL) |

### Chat — `/api/chat`

| Method | Endpoint | Description |
|---|---|---|
| GET | `/conversations` | List user's conversations, sorted by `lastMessageTime` desc |
| POST | `/conversations` | Create `direct` (exactly 2 participants, deduped) or `group` (requires `groupName`) |
| GET | `/messages/:conversationId` | Message history (participant only) |
| POST | `/messages` | Persist + broadcast a message (participant only) |
| PUT | `/messages/:conversationId/read` | Mark others' messages read; broadcasts `messages_read` |

### AI — `/api/ai`

| Method | Endpoint | Description |
|---|---|---|
| POST | `/chat` | `{ conversationId, prompt }` → Gemini reply saved as bot message; `503` if `GEMINI_API_KEY` unset |

### Health

`GET /api/health` → `{ "status": "ok" }`

## Socket.IO Events

Connection requires `auth: { token }` (JWT) in the handshake or `Authorization: Bearer` header.

| Event | Direction | Payload | Notes |
|---|---|---|---|
| `join_user` | client → server | — | Marks user online (server uses `socket.data.userId`) |
| `join_conversation` | client → server | `conversationId` | Membership-checked room join |
| `send_message` | client → server | `{ conversationId, text }` | Server saves + broadcasts `receive_message` |
| `typing` / `stop_typing` | client → server | `{ conversationId }` | Emits `user_typing` / `user_stop_typing` to room |
| `receive_message` | server → client | `{ conversationId, message }` | Persisted message broadcast |
| `messages_read` | server → client | `{ conversationId, userId }` | Read receipt broadcast |
| `user_status_changed` | server → client | `{ userId, status }` | Global presence broadcast |
| `error_msg` | server → client | `{ message }` | Authz/validation failures |

## Getting Started

### Prerequisites

- Node.js 20+
- MongoDB (local or Atlas)

### Setup

```bash
cp .example.env .env   # fill in values
npm install
npm run dev            # tsx watch mode
```

### Production

```bash
npm run build          # tsc → dist/
npm start              # node dist/index.js
# or: docker build -t nexus-chat-backend . && docker run -p 5000:5000 --env-file .env nexus-chat-backend
```

### Environment Variables

| Variable | Required | Description |
|---|---|---|
| `MONGODB_URI` | ✅ | MongoDB connection string |
| `PORT` | ✅ | Server port (default `5000`) |
| `JWT_SECRET` | ✅ | JWT signing secret — app fails fast if missing |
| `NODE_ENV` | — | `development` / `production` |
| `FRONTEND_URL` | ✅ | Allowed CORS origin |
| `GEMINI_API_KEY` | for bot | Server-side Gemini key — never exposed to clients |
| `AI_RATE_LIMIT` | — | Max AI chat requests per user per hour (default `30`) |
| `REDIS_URL` | optional | Enables Socket.IO Redis adapter for multi-instance deploys |

## Project Structure

```
config/       db.ts (Mongoose connection), env.ts (fail-fast env validation)
controllers/  authController, chatController, aiController
middleware/   authMiddleware (JWT protect), errorHandler (centralized)
models/       User, Conversation, Message (Mongoose schemas + indexes)
routes/       authRoutes, chatRoutes, aiRoutes
validation/   Zod schemas for auth + chat payloads
tests/        Vitest + Supertest smoke tests (mongodb-memory-server)
index.ts      HTTP server + Socket.IO wiring, presence, graceful shutdown
app.ts        Express app: CORS, helmet, rate limits, routes
Dockerfile    Multi-stage, non-root production image
```

## Testing

```bash
npm test       # vitest run — 15 tests (auth, chat, validation)
```

Tests spawn the API in a child process with `mongodb-memory-server` (in-memory MongoDB) — no external services needed.

## Security Notes

- Passwords hashed with bcrypt; `password` field excluded by default (`select: false`)
- JWT verified on every REST request **and** every socket handshake
- Client-supplied `userId` on socket events is ignored — identity comes from the verified token only
- All message/conversation access is participant-checked server-side
- Rate limits: 20 req/15min on `/api/auth`, 300 req/15min on `/api`
- Gemini API key lives only on the server; the AI endpoint is authenticated and membership-checked
