# Nexus Chat — Project State

> Last Updated: <YYYY-MM-DD>
> Current Stage: Stage 0 — Initialization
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
- `POST /api/chat/messages` (protect) — *no membership check*

### Sockets (no auth)
- `join_user(userId)` — trusts client
- `join_conversation(conversationId)` — trusts client
- `send_message(payload)` — broadcasts client payload
- `typing` / `stop_typing`
- `disconnect` — updates status, lastSeen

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
Backend (.env): `MONGODB_URI`, `PORT`, `JWT_SECRET`, `NODE_ENV`, `FRONTEND_URL`
Frontend (.env): `VITE_API_URL`, `VITE_SOCKET_URL`, `GEMINI_API_KEY`

## Health
- Build: ✅ (tsc + vite build)
- Tests: ❌ none
- Docker build: ❌ fails (no lockfile)
- Socket auth: ❌
- REST authz: ❌