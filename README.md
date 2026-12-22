# ChatOps

ChatOps is an AI-powered assistant platform designed to bring conversations, AI capabilities, and productivity tools into one workspace.

The project is built as a TypeScript monorepo, with a Next.js frontend and a Node.js backend. It uses Google Gemini for AI interactions and PostgreSQL for persistent data storage.

## Features

- User authentication with JWT
- Google OAuth integration
- AI-powered conversations using Gemini
- Conversation and message management
- RAG-based document and text ingestion
- External search integration with Tavily
- Movie and travel-related integrations
- Voice integration adapters
- PostgreSQL database with pgvector support

*Feature availability depends on the corresponding provider configuration and credentials.*

## Tech Stack

| Area | Technologies |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Backend | Node.js, Express.js, TypeScript |
| Database | PostgreSQL, pgvector |
| AI | Google Gemini |
| Search | Tavily |
| Authentication | JWT, Google OAuth |
| Media Storage | Cloudinary |
| Package Manager | pnpm |
| Monorepo | Turborepo |
| Containerization | Docker, Docker Compose |

## Project Structure

```text
ChatOps/
├── apps/
│   ├── web/                 # Next.js frontend
│   └── api/                 # Express API
│
├── packages/
│   ├── ai-core/             # AI provider logic
│   ├── agent-runtime/       # Agent execution
│   ├── shared-types/        # Shared TypeScript types
│   ├── shared-config/       # Shared configuration
│   └── eslint-config/       # ESLint configuration
│
├── infrastructure/          # Infrastructure configuration
├── docs/                    # Project documentation
├── .github/                 # GitHub workflows
│
├── docker-compose.yml
├── pnpm-workspace.yaml
├── turbo.json
├── tsconfig.base.json
├── package.json
├── .env.example
└── README.md
```

## Getting Started

### Prerequisites

Make sure you have installed:

- Node.js
- pnpm
- Docker Desktop
- Git

### 1. Clone the repository

```bash
git clone <your-repository-url>
cd ChatOps
```

### 2. Install dependencies

```bash
pnpm install
```

### 3. Configure environment variables

Create a `.env` file in the project root using `.env.example` as a reference.

Configure the required database, authentication, and AI provider credentials.

Never commit your `.env` file.

### 4. Start PostgreSQL

```bash
docker compose up -d postgres
```

### 5. Start the development servers

Use the scripts defined in the root `package.json` to start the frontend and backend.

The API currently listens on port `8000`, and the frontend is configured to use port `3000`.

## Database

ChatOps uses PostgreSQL for application data and pgvector support for vector-based retrieval.

Database migrations are maintained in SQL files.

Current migrations:

- `001_initial.sql`
- `002_schema_indexes.sql`

## Environment Variables

The project uses environment variables for external services and application configuration.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection |
| `APP_SECRET_KEY` | Application JWT secret |
| `GEMINI_API_KEY` | Gemini API access |
| `TAVILY_API_KEY` | Search integration |
| `TMDB_API_TOKEN` | TMDB integration |
| `DUFFEL_ACCESS_TOKEN` | Travel integration |
| `GOOGLE_CLIENT_ID` | Google OAuth |
| `GOOGLE_CLIENT_SECRET` | Google OAuth |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary configuration |
| `CLOUDINARY_API_KEY` | Cloudinary API access |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |

See `.env.example` for the complete configuration.

## Development

Run the available checks from the project root:

```bash
pnpm --filter @chatops/api typecheck
pnpm --filter @chatops/api build
```

Use the corresponding frontend scripts to run frontend checks.

Run the authentication and workspace regression tests with:

```bash
pnpm exec playwright install chromium
pnpm test
```

Browser tests start Next.js on `127.0.0.1:3100` and use isolated HTTP fixtures.
They do not call AI providers or modify the application database. Run frontend
builds after browser tests finish, since both use Next.js build output.

## Project Status

ChatOps is under active migration. The public workspace is available at `/`,
with authentication at `/login` and `/register`. Many original AI, RAG, voice,
profile, admin and integration workflows still require implementation and live
verification. See [the migration audit and roadmap](docs/MIGRATION_STATUS.md)
for source evidence, completed milestones, known defects and verification limits.

## License

Add your chosen open-source license before publishing the repository.
