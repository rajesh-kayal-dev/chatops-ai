<div align="center">

<img src="apps/web/public/assets/chatops-logo.svg" alt="ChatOps logo" width="84" />

# ChatOps

**A self-hosted AI workspace for chat, tools, documents, projects, and voice.**

[Report a bug](https://github.com/rajesh-kayal-dev/chatops-ai/issues) | [Contributing](CONTRIBUTING.md) | [Security](SECURITY.md)

</div>

## Table of Contents

- [Overview](#overview)
- [Screenshots](#screenshots)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [API Reference](#api-reference)
- [Project Structure](#project-structure)
- [Security](#security)
- [Testing](#testing)
- [Roadmap](#roadmap)
- [Author](#author)
- [License](#license)

## Overview

**Problem:** Chat, code, documents, and connected tools are often split across separate tabs.

**Solution:** ChatOps combines a Next.js web app with an Express and PostgreSQL API in one monorepo. It supports streaming chat, agent tools, document search, voice input and output, conversation projects, and workspace settings.

**Who it is for:** Developers and users who want a local or self-hosted AI workspace with control over their data and API keys.

## Screenshots

These screenshots were captured from the running app using a local test database and fake demo data.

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
| PWA | Install the web app from supported browsers using the included manifest and service worker. |

## Tech Stack

| Layer | Tools |
| --- | --- |
| Web | Next.js 15.5.2, React 19.1.1, Tailwind CSS 4.3.5, framer-motion 15.0.3, lucide-react 1.96.0, react-markdown 10.1.0, remark-gfm 4.0.1 |
| API | Node.js 20+, Express 5.1.0, TypeScript 5.9.2, Zod 4.1.5, tsx 4.20.5 |
| Database | PostgreSQL 14+ with `pg` 8.16.3, SQL migrations, optional pgvector migration |
| AI and tools | Google Gemini through `@chatops/ai-core`, optional Tavily, TMDB, Duffel, and Google OAuth integrations |
| Security | `bcryptjs` 3.0.2, `jsonwebtoken` 9.0.2, Helmet 8.1.0, `express-rate-limit` 8.7.6 |
| Files and MCP | Multer 2.0.2, `pdf-parse` 2.4.5, `@modelcontextprotocol/sdk` 1.32.3 (local stdio server) |
| Monorepo and tests | pnpm 10.15.1, Turborepo 2.5.6, Playwright 1.66.1, Node test runner |

## Architecture

```text
Browser
  |
  v
apps/web (Next.js 15, React 19)
  |  REST and SSE requests with a bearer token
  v
apps/api (Express 5)
  |-- Auth, conversations, chat, workspace, RAG, voice, integrations, admin
  |-- Agent tool loop and provider adapters in packages/ai-core
  |-- MCP stdio server at apps/api/src/mcp.ts
  v
PostgreSQL 14+ (migrations in apps/api/src/database/migrations)
```

- `apps/web` renders the workspace UI, admin page, settings, projects, plugins, API key management, and PWA files.
- `apps/api` owns authentication, data access, validation, AI calls, tool execution, file processing, and database migrations.
- `packages/ai-core` wraps Gemini request, streaming, and error handling.
- The optional `003_vector.optional.sql` migration adds a `vector(768)` column and HNSW index when pgvector is available. The migration runner skips it unless `--vector` is passed.

## Getting Started

### Prerequisites

- Node.js 24 (`nvm use` reads `.nvmrc`)
- pnpm 10.15.1 (`corepack enable`)
- PostgreSQL 14 or newer, or Docker for the bundled PostgreSQL service
- A Gemini API key for chat, titles, voice, and embeddings

### Installation

```bash
git clone git@github.com:rajesh-kayal-dev/chatops-ai.git
cd chatops-ai
pnpm install
cp .env.example .env
```

On Windows PowerShell, copy the env file with:

```powershell
Copy-Item .env.example .env
```

Start the local PostgreSQL service if you do not already have one:

```bash
docker compose up -d
```

Then edit `.env` and set `APP_SECRET_KEY` (at least 32 characters), your database connection, `POSTGRES_PASSWORD` for the bundled Docker database, and `GEMINI_API_KEY`. Run migrations and start both apps:

```bash
pnpm --filter @chatops/api db:migrate
pnpm dev
```

- Web app: `http://localhost:3000`
- API server: `http://localhost:8000`
- API health check: `http://localhost:8000/api/health`
- Admin page: `http://localhost:3000/admin` (requires a user with the `ADMIN` role)

The bundled Docker service reads `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, and `POSTGRES_PORT` from `.env`. `POSTGRES_PASSWORD` is required; the sample values use port `5433`, database `chatops`, user `postgres`, and password `8001`. Change these values for anything other than local development.

The API loads `.env` from the repo root. The web app reads `NEXT_PUBLIC_API_URL` from the environment where the web command starts; if unset, it uses `http://localhost:8000`. Export it in that environment if your API runs elsewhere.

## Environment Variables

| Variable | Required | Description | Example or default |
| --- | --- | --- | --- |
| `PORT` | No | API server port | `8000` |
| `POSTGRES_USER` | No | PostgreSQL user for the bundled Docker service | `postgres` |
| `POSTGRES_PASSWORD` | Yes for Docker | PostgreSQL password for the bundled Docker service; change for anything beyond local development | `8001` |
| `POSTGRES_DB` | No | Database name for the bundled Docker service | `chatops` |
| `POSTGRES_PORT` | No | Host port exposed by the bundled Docker service | `5433` |
| `DATABASE_URL` | Yes | PostgreSQL connection string | `postgresql://postgres:8001@localhost:5433/chatops` |
| `APP_SECRET_KEY` | Yes | Secret used to sign JWTs. Must be at least 32 characters and not a placeholder. | generate a random 32+ character value |
| `JWT_EXPIRES_IN` | No | JWT lifetime | `30d` |
| `FRONTEND_URL` | Yes | Allowed web origin for CORS and OAuth redirects | `http://localhost:3000` |
| `NEXT_PUBLIC_API_URL` | Yes | API base URL used by the web app | `http://localhost:8000` |
| `GEMINI_API_KEY` | Yes for AI features | Google Gemini API key | your Gemini key |
| `GEMINI_MODEL` | No | Primary Gemini model | `gemini-2.5-flash` |
| `GEMINI_FALLBACK_MODEL` | No | Optional fallback Gemini model | empty |
| `GEMINI_STT_MODEL` | No | Speech-to-text model | `gemini-2.5-flash` |
| `GEMINI_TTS_MODEL` | No | Text-to-speech model | `gemini-2.5-flash-preview-tts` |
| `GEMINI_EMBEDDING_MODEL` | No | Embedding model for document search | `gemini-embedding-001` |
| `TAVILY_API_KEY` | No | Live web search key | empty |
| `TMDB_API_TOKEN` | No | Movie search token | empty |
| `DUFFEL_ACCESS_TOKEN` | No | Flight search token | empty |
| `GOOGLE_CLIENT_ID` | No | Google OAuth client ID for sign-in and integrations | empty |
| `GOOGLE_CLIENT_SECRET` | No | Google OAuth client secret | empty |
| `GOOGLE_REDIRECT_URI` | No | Google integration callback URL (Gmail, Calendar, Drive) | `http://localhost:8000/api/integrations/google/callback` |
| `GOOGLE_LOGIN_REDIRECT_URI` | No | Google sign-in callback URL (falls back to `GOOGLE_AUTH_REDIRECT_URI`) | `http://localhost:8000/api/auth/google/callback` |
| `OAUTH_ENCRYPTION_KEY` | No | Key material for encrypting stored OAuth tokens and provider keys. Set a unique value in production. | empty |
| `CLOUDINARY_CLOUD_NAME` | No | Cloudinary cloud name for avatar uploads | empty |
| `CLOUDINARY_API_KEY` | No | Cloudinary API key | empty |
| `CLOUDINARY_API_SECRET` | No | Cloudinary API secret | empty |
| `CLOUDINARY_UPLOAD_FOLDER` | No | Cloudinary folder for avatars | `chatops_avatars` |

## API Reference

All protected routes expect `Authorization: Bearer <token>` from `POST /api/auth/login` or Google sign-in. The Google integration callback uses a short-lived state cookie instead of a bearer token.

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

## Project Structure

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

## Security

- Passwords are hashed with `bcryptjs` at cost 12.
- JWTs are signed with `APP_SECRET_KEY` and checked against the current user record on each protected request. Blocked or deleted accounts lose access.
- Auth routes are rate limited. Helmet sets security headers, and CORS is limited to `FRONTEND_URL`.
- Request bodies and parameters are validated with Zod.
- Stored OAuth tokens and custom provider keys are encrypted with AES-256-GCM using `OAUTH_ENCRYPTION_KEY` or a key derived from `APP_SECRET_KEY`.
- Workspace API keys are stored as SHA-256 hashes. The secret value is returned only once at creation or regeneration.
- Upload limits apply to documents, avatars, and audio. File types and sizes are validated.

Please report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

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

## Roadmap

- [ ] Connect API key authentication to public API endpoints.
- [ ] Wire OAuth connect flows for the remaining plugin cards.
- [ ] Add production deployment configuration and a live demo URL.

## Author

**Rajesh Kayal**

- GitHub: [rajesh-kayal-dev](https://github.com/rajesh-kayal-dev)
- LinkedIn: [rajesh110](https://www.linkedin.com/in/rajesh110/)
- Email: [rajeshkayal33@gmail.com](mailto:rajeshkayal33@gmail.com)

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE).
# Image chat

Image generation keeps the original prompt and generated image together in the conversation history. The progress card uses server-sent events and the completed card supports downloading with a prompt-based filename and sharing the image link.

The image service adds a default photographic style only when the prompt has no recognized style. The original prompt remains unchanged in the conversation and image records. Apply database migration `010_message_image.sql` with `pnpm --filter @chatops/api db:migrate` before using image chat on an existing database.

The same migration command also applies `011_message_types.sql`, which records message types and repairs placeholder titles from existing first prompts. The Library at `/library` displays the signed-in user's generated images.

Migrations `012_message_errors.sql` and `013_message_metadata.sql` add persisted error messages and retry information. Image errors can be retried in place or switched to Cloudflare. Auto mode tries Gemini first and falls back to Cloudflare when generation fails.
