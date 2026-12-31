# Nexus Chat — Progress Tracker

## Milestones

| # | Milestone | Stage | Status | Date |
|---|---|---|---|---|
| M0 | Docs + issue list in repo | 0 | ⬜ | — |
| M1 | Auth & config hardening | 1 | ✅ | 2026-12-28 |
| M2 | REST API authorization + validation | 2 | ✅ | 2026-12-28 |
| M3 | Socket.IO auth + membership | 3 | ✅ | 2026-12-28 |
| M4 | Frontend session & messaging correctness | 4 | ⬜ | — |
| M5 | Frontend features (direct chat, unread, typing) | 5 | ⬜ | — |
| M6 | Gemini proxy (key off client) | 6 | ✅ | 2026-12-30 |
| M7 | Infra hardening + tests | 7 | ✅ | 2026-12-31 |

Status legend: ⬜ Not started · 🟡 In progress · ✅ Done · ⛔ Blocked

## Stage Details

### Stage 0 — Docs
- [ ] Create `ISSUES.md`
- [ ] Create `PROJECT_STATE.md`
- [ ] Create `PROGRESS.md`
- [ ] Remove packed `nexus-chat-*.txt` from repo & gitignore

### Stage 1 — Auth & Config Hardening
Issues: SEC-06, SEC-07, SEC-08, SEC-09, SEC-11, BUG-04, BUG-18
- [x] Fail-fast on missing `JWT_SECRET`
- [x] Restrict HTTP CORS to `FRONTEND_URL`
- [x] Remove `AUTH_API_KEY` from `.example.env` + rotate secrets
- [x] Remove hardcoded token from `api_tests.http`
- [x] `authMiddleware`: 401 if user deleted
- [x] Email regex validation on register
- [x] `await connectDB()` before `server.listen`

### Stage 2 — REST Authorization + Validation
Issues: SEC-04, SEC-05, BUG-01, BUG-02, BUG-03, BUG-05, BUG-06, BUG-15, BUG-16, BUG-17
- [x] `getMessages` / `sendMessage`: participant check
- [x] `createConversation`: validate participants exist
- [x] `getUsers`: return all users (or `?online=true` filter)
- [x] `createConversation`: populate response
- [x] Input validation (400 not 500)
- [x] Duplicate direct conv check
- [x] Group name required; direct exactly 2 participants
- [x] `updateProfile`: name length/trim validation
- [x] Sort by `lastMessageTime` consistently
- [x] Central error handler (no raw message leak)

### Stage 3 — Socket.IO Security
Issues: SEC-01, SEC-02, SEC-03
- [x] JWT verify on socket handshake
- [x] `socket.data.userId` server-set
- [x] `join_conversation`: membership check
- [x] `send_message`: server-side save + broadcast
- [x] `join_user` ignore client userId

### Stage 4 — Frontend Session & Messaging Correctness
Issues: BUG-07, BUG-08, BUG-09, BUG-10, BUG-11, BUG-12, BUG-13, BUG-19
- [ ] Send message: local add from REST response + dedupe by `_id`
- [ ] Re-join rooms on `socket.on('connect')`
- [ ] Typing emit debounce + stop on send
- [ ] `SettingsModal` use `user.email`
- [ ] Logout resets `chatSlice`
- [ ] Sidebar last message + formatted time
- [ ] Refresh users on status events for unknown users
- [ ] Handle unknown user in `user_status_changed`

### Stage 5 — Frontend Features
Issues: FEAT-01, FEAT-06, FEAT-07, FEAT-10, FEAT-11
- [x] FEAT-07 backend: `PUT /api/chat/messages/:conversationId/read` + `messages_read` socket broadcast
- [x] FEAT-01 Direct chat creation UI (user list → new conversation)
- [x] FEAT-06 Unread count badge
- [x] FEAT-07 frontend: call read endpoint on active conv; render status ticks
- [x] FEAT-10 Show `auth.error` in login UI
- [x] FEAT-11 Theme persistence (localStorage)

### Stage 6 — Gemini Proxy
Issues: SEC-10, FEAT-05
- [x] Remove `process.env.API_KEY` define from `vite.config.ts`
- [x] Backend `POST /api/ai/chat` proxy with server-side `GEMINI_API_KEY`
- [x] Frontend `geminiService` calls backend route
- [x] Nexus Bot integration in conversation list

### Stage 7 — Infra + Tests
Issues: BUG-14, IMP-01..IMP-10
- [x] Commit `package-lock.json` (lockfiles tracked; `npm ci` retained in Dockerfile)
- [x] `helmet`
- [x] Rate limiting on auth
- [x] Zod validation schemas
- [x] `password` field `select: false`
- [x] Mongo indexes
- [x] Graceful shutdown
- [x] Redis socket adapter (optional, `REDIS_URL`)
- [x] Vitest + supertest smoke tests
- [x] Remove unused deps
- [x] Mobile responsive sidebar