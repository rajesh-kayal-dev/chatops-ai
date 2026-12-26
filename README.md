<div align="center">

<img src="apps/web/public/assets/chatops-logo.svg" alt="ChatOps logo" width="84" />

# ChatOps

**A self-hosted AI workspace for chat, tools, documents, projects, and voice.**

[![CI](https://github.com/rajesh-kayal-dev/ChatOps-AI/actions/workflows/ci.yml/badge.svg)](https://github.com/rajesh-kayal-dev/ChatOps-AI/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

[Live demo](https://chatops-ai.vercel.app/) · [Repository](https://github.com/rajesh-kayal-dev/ChatOps-AI)

<img src="docs/video/chatops-readme-preview.gif" alt="ChatOps streaming a reply and opening the model menu" width="800" />

[Watch the demo video](docs/video/chatops-demo-preview.mp4)

</div>

## Overview

ChatOps brings chat, documents, and connected tools into one workspace, built with Next.js, Express, and PostgreSQL. AI features run on Google Gemini.

## Features

| Module | What the user can do |
| --- | --- |
| Authentication | Register and sign in with email and password, use Google sign-in when configured, and manage profile details and avatars. |
| Chat | Send messages, stream replies, switch between `DeepThink`, `Quick Answer`, and `Balanced` modes, stop a reply, regenerate the latest reply, and give thumbs up or down feedback. |
| Dynamic titles | New conversations get an async 2-4 word title from Gemini when available, with a 30-character fallback. |
| Agents and tools | Use Gemini function calling with optional web search, movie lookups, travel searches, and Google Gmail, Calendar, and Drive tools. Write actions require confirmation. |
| Conversations | Pin, rename, move to a project, archive, delete, and search conversations. |
| Projects | Create and edit projects with an icon, color, memory mode, and assigned chats. |
| Documents | Upload PDF, TXT, CSV, MD, JSON, or LOG files, extract text, create chunks and embeddings, and query them in chat when Gemini is configured. |
| Voice | Record voice input, transcribe speech to text, and read assistant messages with text-to-speech when Gemini is configured. |
| Plugins | View available plugins and connect Google integrations. The Google flow uses OAuth when configured. |
| API keys | Create, regenerate, and revoke workspace API keys with optional expiry. Secrets are shown once and stored as hashes. |
| Custom provider keys | Verify and store personal API keys for Gemini, OpenAI, or Anthropic. Chat replies use the server's configured Gemini model. |
| Inbox and settings | Read workspace inbox items, choose a theme, manage notification preferences, and choose response languages. |
| Admin | View user counts and block, unblock, or delete regular users from `/admin` with an admin account. |
| Image generation | Generate images in chat using Gemini or Cloudflare when configured. |
| PWA | Install the web app from supported browsers using the included manifest and service worker. |

AI and third-party features need their own credentials.

## Screenshots

Captured from a local test database with demo data.

<details>
<summary><b>View screenshots</b></summary>

### Desktop (1440x900)

| Login | Workspace |
| --- | --- |
| ![Login dialog](docs/screenshots/login.png) | ![Workspace home](docs/screenshots/dashboard.png) |

| Chat with code response | Create project flow |
| --- | --- |
| ![Chat view](docs/screenshots/chat.png) | ![Create project dialog](docs/screenshots/project-create.png) |

| Plugins | API keys |
| --- | --- |
| ![Plugins page](docs/screenshots/plugins.png) | ![API keys page](docs/screenshots/api-keys.png) |

### Mobile (390x844)

<img src="docs/screenshots/mobile-chat.png" alt="Mobile chat view" width="260" />

</details>

## Tech stack

| Layer | Tools |
| --- | --- |
| Web | Next.js 15.5.2, React 19.1.1, Tailwind CSS 4.3.5, framer-motion 15.0.3, lucide-react 1.96.0, react-markdown 10.1.0, remark-gfm 4.0.1 |
| API | Node.js 20+, Express 5.1.0, TypeScript 5.9.2, Zod 4.1.5, tsx 4.20.5 |
| Database | PostgreSQL 14+ with `pg` 8.16.3, SQL migrations, optional pgvector migration |
| AI and tools | Google Gemini through `@chatops/ai-core`, optional Tavily, TMDB, Duffel, and Google OAuth integrations |
| Security | `bcryptjs` 3.0.2, `jsonwebtoken` 9.0.2, Helmet 8.1.0, `express-rate-limit` 8.7.6 |
| Files and MCP | Multer 2.0.2, `pdf-parse` 2.4.5, `@modelcontextprotocol/sdk` 1.32.3 (local stdio server) |
| Monorepo and tests | pnpm 10.15.1, Turborepo 2.5.6, Playwright 1.66.1, Node test runner |

## Quick start

You need Node.js 24, pnpm 10.15.1, Docker (or PostgreSQL 14+), and a Gemini API key.

```bash
git clone https://github.com/rajesh-kayal-dev/ChatOps-AI.git
cd ChatOps-AI
corepack enable
pnpm install
cp .env.example .env    # PowerShell: Copy-Item .env.example .env
```

In `.env`, set:

- `APP_SECRET_KEY`: a random string of at least 32 characters
- `GEMINI_API_KEY`: your Gemini key

Then start the database and the app:

```bash
docker compose up -d
pnpm --filter @chatops/api db:migrate
pnpm dev
```

Open `http://localhost:3000`. The API runs on port `8000`. The sample database password is for local use only.

Using your own PostgreSQL, or enabling optional integrations? See [Configuration](docs/CONFIGURATION.md).

## Architecture

```mermaid
flowchart LR
    Web[Next.js web app] -->|REST and SSE| API[Express API]
    API --> DB[(PostgreSQL)]
    API --> AI[Google Gemini]
    API --> Tools[External tools]
```

- `apps/web`: workspace UI, settings, admin page, and PWA files
- `apps/api`: auth, data access, AI calls, tool execution, and file processing
- `packages/ai-core`: Gemini requests, streaming, and error handling

## API reference

Protected routes use a bearer token.

<details>
<summary><b>View endpoints</b></summary>

| Group | Method and path | Auth | Description |
| --- | --- | --- | --- |
| Health | `GET /`, `GET /api/health` | No | Service info and health check. |
| Auth | `POST /api/auth/register`, `POST /api/auth/login` | No | Create an account or sign in. |
| Auth | `GET /api/auth/me`, `PATCH /api/auth/profile`, `POST /api/auth/profile/avatar` | Bearer | Read or update the current profile. |
| Auth | `GET /api/auth/google/url`, `GET /api/auth/google/callback`, `POST /api/auth/google/exchange` | Mixed | Google sign-in flow when configured. |
| Conversations | `GET /api/conversations`, `POST /api/conversations` | Bearer | List or create conversations. |
| Conversations | `GET /api/conversations/:id`, `GET /api/conversations/:id/title`, `PATCH /api/conversations/:id`, `DELETE /api/conversations/:id` | Bearer | Read, wait for title, rename, or delete a conversation. |
| Chat | `POST /api/chat/send`, `POST /api/chat/stream` | Bearer | Send a message and return JSON or an SSE stream. |
| Chat | `POST /api/chat/regenerate`, `POST /api/chat/regenerate/stream` | Bearer | Regenerate the latest assistant reply. |
| Chat tools | `GET /api/chat/tools`, `POST /api/chat/tools/:name/execute` | Bearer | List tools or execute a tool with `confirmed: true`. |
| Workspace | `GET /api/workspace/pins`, `POST/DELETE /api/workspace/pins/:conversationId` | Bearer | Manage pinned conversations. |
| Workspace | `GET/POST /api/workspace/projects`, `PATCH/DELETE /api/workspace/projects/:id` | Bearer | Manage projects and assigned chat IDs. |
| Workspace | `GET/POST /api/workspace/api-keys`, `POST /api/workspace/api-keys/:id/regenerate`, `DELETE /api/workspace/api-keys/:id` | Bearer | Manage workspace API keys. |
| Workspace | `GET/PATCH /api/workspace/preferences`, `GET /api/workspace/inbox`, `PATCH /api/workspace/inbox/:id/read` | Bearer | Manage preferences and inbox items. |
| Workspace | `GET /api/workspace/custom-models`, `POST /api/workspace/custom-models/verify`, `POST /api/workspace/custom-models`, `DELETE /api/workspace/custom-models/:id` | Bearer | Verify, store, or remove provider keys. |
| Workspace | `POST /api/workspace/messages/:messageId/feedback` | Bearer | Save thumbs up or down feedback. |
| Documents | `POST /api/rag/upload`, `GET /api/rag/documents`, `DELETE /api/rag/clear` | Bearer | Upload, list, or clear conversation documents. |
| Voice | `POST /api/voice/stt`, `POST /api/voice/tts` | Bearer | Transcribe audio or synthesize speech. |
| Integrations | `GET /api/integrations/google/status`, `GET /api/integrations/google/connect-url`, `POST /api/integrations/google/disconnect` | Bearer | Manage the Google integration. |
| Integrations | `GET /api/integrations/google/callback`, `GET /api/integrations/capabilities` | Mixed | OAuth callback and configured-capability check. |
| Admin | `GET /api/admin/dashboard`, `GET /api/admin/users`, `PATCH /api/admin/users/:id/status`, `DELETE /api/admin/users/:id` | Admin bearer | View metrics and manage regular users. |

</details>

## Project structure

<details>
<summary><b>View folder tree</b></summary>

```text
chatops/
├── apps/
│   ├── api/                    # Express 5 API, PostgreSQL migrations, MCP stdio server, tests
│   └── web/                    # Next.js 15 app, workspace UI, PWA files, Playwright tests
├── packages/
│   └── ai-core/                # Gemini request, streaming, and provider error helpers
├── docs/
│   ├── screenshots/            # Verified app screenshots
│   ├── TOOL_CATALOG.md         # Reference tool contracts
│   └── MIGRATION_STATUS.md     # Migration notes
├── docker-compose.yml          # Local PostgreSQL with pgvector
├── playwright.config.ts        # Web end-to-end test config
├── turbo.json                  # Turborepo task pipeline
└── .env.example                # Sample environment variables
```

</details>

## Security

- Passwords are hashed with `bcryptjs` at cost 12.
- JWTs are signed with `APP_SECRET_KEY` and checked against the current user record on each protected request. Blocked or deleted accounts lose access.
- Auth routes are rate limited. Helmet sets security headers, and CORS is limited to `FRONTEND_URL`.
- Request bodies and parameters are validated with Zod.
- Stored OAuth tokens and custom provider keys are encrypted with AES-256-GCM using `OAUTH_ENCRYPTION_KEY` or a key derived from `APP_SECRET_KEY`.
- Workspace API keys are stored as SHA-256 hashes. The secret value is returned only once at creation or regeneration.
- Upload limits apply to documents, avatars, and audio. File types and sizes are validated.

## Testing

```bash
# API unit tests
pnpm --filter @chatops/api test

# API integration tests (uses PostgreSQL and a temporary schema)
pnpm --filter @chatops/api test:integration

# Playwright web tests (starts Next dev on 127.0.0.1:3100)
pnpm test:web

# Typecheck all workspaces
pnpm typecheck
```

API integration tests read `DATABASE_URL` from `.env` and create and drop their own test schema. They never use existing application rows.

## Current limitations

- Personal Gemini, OpenAI, and Anthropic keys can be saved, but chat replies still use the server's Gemini model.
- Workspace API keys do not yet authenticate public API endpoints.
- Some plugin cards cannot connect yet.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report security issues privately as described in [SECURITY.md](SECURITY.md).

## Author

**Rajesh Kayal**: [GitHub](https://github.com/rajesh-kayal-dev) · [LinkedIn](https://www.linkedin.com/in/rajesh110/) · [Email](mailto:rajeshkayal33@gmail.com)

## License

[MIT](LICENSE)