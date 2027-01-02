# Nexus Chat — Project State

> Last Updated: <YYYY-MM-DD>
> Current Stage: Stage 7 — Infra Hardening + Tests
> Overall Status: 🟠 In Progress

## Stack
- **Backend**: Express 4 + TypeScript + MongoDB (Mongoose 8) + Socket.IO 4 + JWT + bcrypt
- **Frontend**: React 19 + Redux Toolkit + Vite 6 + Tailwind (CDN) + axios + socket.io-client
- **AI**: Gemini (`@google/genai`) — not yet integrated
- **Infra**: Docker (multi-stage, non-root), single instance

## Repo Layout
nexus_chat_backend/
config/db.ts
controllers/{authController,chatController}.ts
middleware/authMiddleware.ts
models/{User,Conversation,Message}.ts
routes/{authRoutes,chatRoutes}.ts
app.ts index.ts Dockerfile package.json tsconfig.json
nexus_chat_frontend/
components/{CreateGroupModal,SettingsModal}.tsx
services/{api,geminiService,socket}.ts
store/slices/{authSlice,chatSlice}.ts
store/store.ts
App.tsx index.tsx index.html vite.config.ts

text

## Current Architecture (as-is)

### Auth
- `POST /api/auth/register` → bcrypt hash, JWT 30d
- `POST /api/auth/login`
- `GET  /api/auth/users` (protect) — *only online users*
- `PUT  /api/auth/update-profile` (protect)

### Chat
- `GET  /api/chat/conversations` (protect)
- `GET  /api/chat/messages/:conversationId` (protect) — *no membership check*
- `POST /api/chat/conversations` (protect)
- `POST /api/chat/messages` (protect)
- `PUT  /api/chat/messages/:conversationId/read` (protect) — marks others' messages `read`, emits `messages_read` over socket

### Sockets (JWT auth on handshake)
- `io.use` verifies JWT from `socket.handshake.auth.token` or `Authorization: Bearer` header; sets `socket.data.userId` server-side.
- `join_user()` — marks user online using `socket.data.userId` (client-supplied userId ignored)
- `join_conversation(conversationId)` — requires conversation participant
- `send_message({ conversationId, text })` — server validates, saves `Message`, updates `lastMessageTime`, broadcasts `{ conversationId, message }` as `receive_message`
- `typing` / `stop_typing` — require participant; emit `{ conversationId, userId }`
- `disconnect` — updates status, lastSeen
- `error_msg` — emitted to socket on authz/validation failures

### Frontend
- Login/Signup screen
- Sidebar conversations list
- Main chat panel
- Right detail panel
- Settings modal, Create-group modal
- Socket listeners: `receive_message`, `user_typing`, `user_status_changed`

## Known Issue Summary
- 🔴 11 Security issues (see ISSUES.md)
- 🟠 19 Bugs
- 🟡 11 Feature gaps
- 🔵 10 Improvements

## Data Models
- **User**: name, email(unique), password(hash), avatar, status(online|offline|typing), role, location, lastSeen
- **Conversation**: type(direct|group), participants[], groupName, lastMessageTime
- **Message**: conversationId, senderId, text, status(sent|delivered|read)

## Environment Variables
Backend (.env): `MONGODB_URI`, `PORT`, `JWT_SECRET`, `NODE_ENV`, `FRONTEND_URL`, `GEMINI_API_KEY` (server-side only)
Frontend (.env): `VITE_API_URL`, `VITE_SOCKET_URL`

## Health
- Build: ✅ (tsc + vite build)
- Tests: ✅ vitest + supertest (15 passing, mongodb-memory-server)
- Docker build: ⚠️ lockfiles committed (`npm ci` valid); docker CLI unavailable in this env to verify
- Socket auth: ✅
- REST authz: ❌
## Changelog

### 2026-12-28 — Stage 1: Auth & Config Hardening
- SEC-06: Added `config/env.ts` with fail-fast env validation; `JWT_SECRET` is now required (no `'secret'` fallback) in `authMiddleware` and `authController`.
- SEC-07: HTTP CORS restricted to `FRONTEND_URL` (default `http://localhost:3000`) with `credentials: true`.
- SEC-08: Removed `AUTH_API_KEY` reference from `.env` (`.example.env` was already clean).
- SEC-09: Replaced hardcoded JWT in `api_tests.http` with `PASTE_TOKEN_HERE`; added `*.http` and `nexus-chat-*.txt` to `.gitignore`.
- SEC-11: `authMiddleware` returns 401 `'User no longer exists'` when the token's user is gone.
- BUG-04: `registerUser` validates name (>=2 chars), email regex, and password (>=6 chars) with 400 responses.
- BUG-18: Boot is now async — `await connectDB()` before `server.listen`, `process.exit(1)` on failure.

### 2026-12-28 — Stage 2: REST API Authorization & Validation
- SEC-04: `getMessages` and `sendMessage` now verify the conversation exists (404) and that `req.user.id` is a participant (403).
- SEC-05: `createConversation` validates `type` (`direct`/`group` only), requires exactly one other participant for `direct`, requires non-empty `groupName` and >=1 other participant for `group`, and verifies all participant users exist via `User.find` (400 "Some participants do not exist").
- BUG-01: `getUsers` returns all users except self with `-password`; `?online=true` filters to online only.
- BUG-02: `createConversation` re-fetches with `.populate('participants','-password')` before responding; existing direct conversations are also returned populated.
- BUG-03: `sendMessage` validates `conversationId` is a valid ObjectId and `text` is non-empty trimmed string -> 400 instead of 500.
- BUG-05: `createConversation` returns the existing direct conversation (200) when one already exists between the same two users (`$all` + `$size: 2`).
- BUG-06: Group conversations require `groupName`; direct requires exactly 2 total participants (self + 1).
- BUG-15: `updateProfile` trims `name`, enforces 2-60 chars, and validates `avatar` starts with `http`.
- BUG-16: `getConversations` sorts by `lastMessageTime: -1`.
- BUG-17: Added `middleware/errorHandler.ts` (CastError -> 400 "Invalid id", ValidationError -> 400 first message, else 500 "Something went wrong") registered after all routes; controllers now pass errors via `next(error)` instead of leaking `error.message`.

### 2026-12-28 — Stage 3: Socket.IO Authentication & Authorization
- SEC-01: Added `io.use` handshake middleware — verifies JWT (from `handshake.auth.token` or `Authorization: Bearer` header) against `env.JWT_SECRET`, loads the user, rejects with `Error('Not authorized')` on failure, and sets `socket.data.userId`. All handlers now use `socket.data.userId`; client-sent userId is ignored (`join_user` takes no payload arg).
- SEC-02: `join_conversation` validates the conversation exists and `socket.data.userId` is a participant before `socket.join`; emits `error_msg: 'Not allowed'` otherwise.
- SEC-03: `send_message` now accepts `{ conversationId, text }`, validates input, checks membership, saves the `Message` (status `sent`), updates `Conversation.lastMessageTime`, and broadcasts `receive_message` with `{ conversationId, message }` to the room. Client-supplied message objects are never broadcast.
- `typing`/`stop_typing` also require membership and emit server-side `{ conversationId, userId }`; DB status updates retained.
- **New socket contract (frontend must be updated in Stage 4):** client must connect with `auth: { token }` (JWT), emit `send_message` with `{ conversationId, text }` only, and render messages from `receive_message`'s `message` field. Current frontend sends a client-built message object and relies on echo — it will break until Stage 4 updates it.
- REST endpoints unchanged; no schema changes; `tsc` build passes.

### 2026-12-28 — Stage 5 (backend portion): Read Receipts
- FEAT-07 backend: added `PUT /api/chat/messages/:conversationId/read` — validates ObjectId, conversation exists (404), caller is participant (403); `Message.updateMany` sets `status:'read'` on messages from other senders not already read; broadcasts `messages_read { conversationId, userId }` (userId = reader) to the socket room via `app.locals.io`; responds `{ updated }`.
- `io` is exposed to controllers via `app.locals.io` in `index.ts`.
- Remaining Stage 5 items (FEAT-01 direct-chat UI, FEAT-06 unread badges, FEAT-07 frontend tick rendering, FEAT-10 auth error display, FEAT-11 theme persistence) are frontend-only; the frontend repo (`nexus_chat_frontend`) is not present in this workspace and must be updated separately.

### 2026-12-28 — Stage 5 (frontend portion): Frontend Features — verified complete
- FEAT-01: `components/NewChatModal.tsx` + "New Chat" sidebar button; `handleStartDirectChat` POSTs `/chat/conversations` `{type:'direct', participants:[user._id]}`, adds returned conversation if new, activates it.
- FEAT-06: `chatSlice` `incrementUnread`/`clearUnread`/`markMessagesRead`; `receive_message` increments unread for other senders in inactive conversations; red badge in sidebar; cleared on conversation select.
- FEAT-07 frontend: `fetchMessages` calls `PUT /chat/messages/:id/read` when incoming messages aren't `read`; `messages_read` socket listener marks messages read; status ticks rendered (`done`/`done_all`).
- FEAT-10: `auth.error` rendered under submit button; `clearError` on login/signup mode switch.
- FEAT-11: `theme` initialized from `localStorage` and persisted on change.
- `vite build` passes.

### 2026-12-30 — Stage 6: Gemini Proxy (backend portion)
- SEC-10: `GEMINI_API_KEY` added to backend `.example.env` (server-side only); frontend `vite.config.ts` no longer injects `process.env.API_KEY`/`GEMINI_API_KEY` into the bundle and frontend `.example.env` no longer lists the key.
- FEAT-05 backend: new `POST /api/ai/chat` (`routes/aiRoutes.ts`, `protect`) → `controllers/aiController.ts` `chatWithBot`. Validates `{ conversationId, prompt }` (400), conversation exists (404) and caller is participant (403), returns 503 if `GEMINI_API_KEY` unset. Calls `@google/genai` (`gemini-2.0-flash`) with the Nexus Bot system instruction and last-10-message history; saves the reply as a real `Message` from the bot user, updates `lastMessageTime`, broadcasts `receive_message` over socket, responds `{ reply, message }`.
- Nexus Bot: `User.isBot` flag added; `getOrCreateBot()` lazily creates `nexus.bot@nexus.chat` (`isBot: true`, random password, status online). `GET /auth/users` ensures the bot exists so it appears in the frontend user list for direct chats.
- `tsc` build passes.

### 2026-12-31 — Stage 7: Infra Hardening + Tests
- BUG-14: `package-lock.json` tracked in both repos and regenerated via `npm install`; Dockerfile keeps `npm ci` (builder + runner) and now also copies `validation/`.
- IMP-01: Added `helmet` — `app.use(helmet())` after `cors`.
- IMP-02: `express-rate-limit` — `authLimiter` (20 req / 15 min / IP) on `/api/auth`, `apiLimiter` (300 req / 15 min) on all `/api`.
- IMP-03: Added `zod` + `validation/authSchemas.ts` / `validation/chatSchemas.ts`; controllers use `.safeParse` and return 400 with `issues` array; ad-hoc guards in register/login/updateProfile/createConversation/sendMessage/getMessages/markMessagesRead replaced.
- IMP-04: `User.password` now `select: false`; `loginUser` uses `.select('+password')`.
- IMP-05: Indexes — `Message { conversationId:1, createdAt:1 }`, `Conversation { participants:1, lastMessageTime:-1 }`.
- IMP-06: Graceful shutdown on SIGTERM/SIGINT — closes io, http server, mongoose; force-exits after 10s.
- IMP-07: Optional `@socket.io/redis-adapter` + `redis` when `REDIS_URL` set (documented in `.example.env`).
- IMP-08: `vitest` + `supertest` + `mongodb-memory-server`; `tests/{setup,server,auth.test,chat.test}.ts` — 15 tests passing. NOTE: tests spawn the API in a child process because this sandbox blocks same-process loopback TCP (supertest against `app` gets ECONNREFUSED).
- IMP-09: Removed `node-fetch` (backend dep).
