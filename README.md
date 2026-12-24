<div align="center">

<img src="apps/web/public/assets/chatops-logo.svg" alt="ChatOps logo" width="84" />

# ChatOps

**A multi-model AI workspace for chat, agentic workflows, plugins, documents, and voice.**

[Report a Bug](https://github.com/rajesh-kayal-dev/chatops-ai/issues) · [Tool Catalog](docs/TOOL_CATALOG.md)

![Node](https://img.shields.io/badge/Node.js-20%2B-339933)
![Next.js](https://img.shields.io/badge/Next.js-15.5.2-000000)
![React](https://img.shields.io/badge/React-19.1.1-61DAFB)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1)

</div>

## Table of Contents
- [Overview](#overview)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [API Reference](#api-reference)
- [Project Structure](#project-structure)
- [Security](#security)
- [Testing](#testing)
- [Engineering Decisions](#engineering-decisions)
- [Roadmap](#roadmap)
- [Author](#author)
- [License](#license)

## Overview
**Problem:** AI workflows often split across separate tabs for chat, code, documents, API keys, and connected tools.

**Solution:** ChatOps combines a Next.js web workspace (PWA-ready) with an Express + PostgreSQL API, tool calling, RAG document search, voice mode, BYOK custom models, and plugin integrations in one monorepo.

**Users:** Developers and everyday users who want a single workspace for AI conversations, project organization, and API access.

## Features
| Module | What the user can do |
|---|---|
| Authentication | Email/password signup & login, Google OAuth sign-in, JWT sessions |
| Chat & Agents | Streaming responses, Chat/Agent mode toggle, dynamic conversation titles, syntax-highlighted code blocks |
| Conversations | Pin, rename, copy public link, move to project, delete, search |
| Projects | Create/edit projects with custom icon, color, and memory setting |
| Models & BYOK | Choose built-in free/Pro models or add your own provider API key (encrypted at rest) |
| Plugins | Gmail, Google Calendar, Google Drive, Web & Travel Search, Notion, Firecrawl, Exa, GitHub |
| API Keys | Generate, view once, set expiry, and revoke workspace API keys |
| Voice | Inline voice typing and full-screen voice mode |
| Documents (RAG) | Upload files for retrieval-augmented chat |
| PWA & Themes | Installable Progressive Web App with dark, light, and system themes |

## Tech Stack
| Layer | Technology |
|---|---|
| Frontend | Next.js 15.5.2, React 19.1.1, TypeScript 5.9.2, Tailwind CSS 4.3.5, Framer Motion 15.0.3 |
| Backend | Express 5.1.0, TypeScript 5.9.2, Zod 4.1.5, MCP SDK 1.32.3 |
| Database | PostgreSQL (`pg` 8.16.3) with SQL migrations |
| Auth | JWT (`jsonwebtoken` 9.0.2), `bcryptjs` 3.0.2, Google OAuth 2.0 |
| Monorepo | Turborepo 2.5.6, pnpm 10.15.1 |
| Testing | Node test runner (`tsx --test`), Playwright 1.66.1 |

## Architecture
```mermaid
flowchart LR
  U[User / Browser PWA] --> W[Next.js Web App<br/>apps/web :3000]
  W -->|REST / SSE API| A[Express API<br/>apps/api :8000]
  A --> P[(PostgreSQL)]
  A --> AI[AI Core & Tools<br/>packages/ai-core]
  AI --> X[Gemini, Tavily, TMDB, Duffel, Google OAuth]
```

Requests start in the Next.js workspace (`apps/web`). API calls go to the Express server (`apps/api`), which checks JWT auth, reads or writes PostgreSQL, and runs AI/tool workflows via `packages/ai-core`.

## Getting Started
### Prerequisites
- Node.js 20+
- pnpm 10.15.1 (`corepack enable`)
- PostgreSQL 14+ (or Docker via `docker-compose.yml`)

### Installation
```bash
git clone https://github.com/rajesh-kayal-dev/chatops-ai.git
cd chatops-ai
pnpm install
cp .env.example .env
pnpm --filter @chatops/api db:migrate
pnpm dev
```

- Web app runs at `http://localhost:3000`
- API server runs at `http://localhost:8000`

## Environment Variables
| Variable | Required | Description | Example |
|---|---|---|---|
| `PORT` | Yes | API server port | `8000` |
| `DATABASE_URL` | Yes | PostgreSQL connection string | `postgresql://postgres:password@localhost:5433/chatops` |
| `APP_SECRET_KEY` | Yes | Secret for JWT signing | `replace-with-a-long-random-secret` |
| `JWT_EXPIRES_IN` | No | JWT lifetime | `30d` |
| `FRONTEND_URL` | Yes | Allowed web app origin | `http://localhost:3000` |
| `NEXT_PUBLIC_API_URL` | Yes | API base URL used by web app | `http://localhost:8000` |
| `GEMINI_API_KEY` | Yes | Google Gemini API key | `your-gemini-key` |
| `GEMINI_MODEL` | No | Default Gemini model | `gemini-2.5-flash` |
| `GEMINI_FALLBACK_MODEL` | No | Optional fallback model | — |
| `GEMINI_STT_MODEL` | No | Speech-to-text model | `gemini-2.5-flash` |
| `GEMINI_TTS_MODEL` | No | Text-to-speech model | `gemini-2.5-flash-preview-tts` |
| `GEMINI_EMBEDDING_MODEL` | No | Embedding model for RAG | `gemini-embedding-001` |
| `TAVILY_API_KEY` | No | Live web search API key | — |
| `TMDB_API_TOKEN` | No | Movie search API token | — |
| `DUFFEL_ACCESS_TOKEN` | No | Flight search API token | — |
| `GOOGLE_CLIENT_ID` | No | Google OAuth client ID | — |
| `GOOGLE_CLIENT_SECRET` | No | Google OAuth client secret | — |
| `GOOGLE_REDIRECT_URI` | No | Google integrations callback | `http://localhost:8000/api/integrations/google/callback` |
| `OAUTH_ENCRYPTION_KEY` | No | 32-byte base64url key for OAuth/BYOK encryption | — |
| `CLOUDINARY_CLOUD_NAME` | No | Cloudinary cloud name for avatars | — |
| `CLOUDINARY_API_KEY` | No | Cloudinary API key | — |
| `CLOUDINARY_API_SECRET` | No | Cloudinary API secret | — |
| `CLOUDINARY_UPLOAD_FOLDER` | No | Cloudinary folder name | `chatops_avatars` |

## API Reference
Route groups mounted in `apps/api/src/modules/`:

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/api/auth/login` | No | Sign in with email and password |
| POST | `/api/auth/register` | No | Create a new account |
| GET | `/api/auth/google/start` | No | Start Google OAuth sign-in |
| GET | `/api/auth/google/callback` | No | Google OAuth sign-in callback |
| GET | `/api/conversations` | Yes | List user conversations |
| POST | `/api/chat` | Yes | Send chat message / stream response |
| GET | `/api/workspace/projects` | Yes | List projects |
| POST | `/api/workspace/projects` | Yes | Create a project |
| GET | `/api/workspace/api-keys` | Yes | List API keys |
| POST | `/api/workspace/api-keys` | Yes | Create an API key (with optional expiry) |
| DELETE | `/api/workspace/api-keys/:id` | Yes | Revoke an API key |
| GET | `/api/workspace/custom-models` | Yes | List user BYOK models |
| POST | `/api/workspace/messages/:messageId/feedback` | Yes | Save like/dislike feedback |
| GET | `/api/integrations/google/status` | Yes | Check Google integration status |
| GET | `/api/integrations/capabilities` | Yes | Check configured server integrations |
| POST | `/api/rag/...` | Yes | Upload/query knowledge base documents |
| POST | `/api/voice/...` | Yes | Speech-to-text and text-to-speech routes |

See [docs/TOOL_CATALOG.md](docs/TOOL_CATALOG.md) for the MCP and agent tool definitions.

## Project Structure
```text
chatops/
├── apps/
│   ├── api/                 # Express 5 backend, PostgreSQL migrations, MCP server
│   └── web/                 # Next.js 15 frontend, PWA manifest & service worker
├── packages/
│   └── ai-core/             # Shared AI core logic
├── docs/                    # Architecture notes, tool catalog, migration docs
├── docker-compose.yml       # Local services setup
├── turbo.json               # Turborepo task pipeline
├── package.json             # Workspace scripts
└── .env.example             # Sample environment variables
```

## Security
- Passwords hashed with `bcryptjs`
- Stateless JWT auth with `jsonwebtoken`
- HTTP security headers via `helmet`
- Request throttling via `express-rate-limit`
- Request validation with `zod`
- OAuth tokens and BYOK API keys encrypted with AES-256-GCM when `OAUTH_ENCRYPTION_KEY` is configured
- API key secrets shown only once on creation

## Testing
```bash
# Run API unit tests
pnpm --filter @chatops/api test

# Run API integration tests
pnpm --filter @chatops/api test:integration

# Run Playwright web tests
pnpm test:web

# Typecheck all workspaces
pnpm typecheck
```

## Engineering Decisions
| Decision | Why | Trade-off |
|---|---|---|
| Turborepo + pnpm monorepo | Share `@chatops/ai-core` and run builds/tests across `apps/` | Slightly more setup than a single package |
| Separate Next.js web app and Express API | Keeps UI and backend/MCP responsibilities clear | Two dev processes and CORS config required |
| PostgreSQL with SQL migrations | Explicit schema control for conversations, projects, keys, and feedback | Migrations must be run explicitly with `db:migrate` |
| React Portal for floating overlays | Prevents parent stacking contexts from clipping fixed elements | Slightly more DOM lifecycle management |

## Roadmap
- [ ] Add live demo deployment URL and screenshots in `docs/screenshots/`
- [ ] Wire OAuth flows for Notion, Firecrawl, Exa, and GitHub plugins
- [ ] Complete dedicated API docs page

## Author
**Rajesh Kayal** · [GitHub](https://github.com/rajesh-kayal-dev)

## License
See [LICENSE](LICENSE).
