# Contributing to ChatOps

Thanks for taking the time to help improve ChatOps. Contributions of all sizes are welcome, including bug reports, documentation fixes, feature ideas, and focused pull requests.

## Before You Start

- Search [existing issues](https://github.com/rajesh-kayal-dev/chatops-ai/issues) to see if your topic is already being discussed.
- For bugs, include clear steps to reproduce, what you expected, and what happened.
- For security issues, do not open a public issue. Follow [SECURITY.md](SECURITY.md) instead.
- For large changes, open an issue first so the approach can be discussed.

## Development Setup

You need Node.js 20+, pnpm 10.15.1, and PostgreSQL 14+ (or Docker).

```bash
git clone git@github.com:rajesh-kayal-dev/chatops-ai.git
cd chatops-ai
pnpm install
cp .env.example .env
docker compose up -d
pnpm --filter @chatops/api db:migrate
pnpm dev
```

On Windows PowerShell, copy the env file with `Copy-Item .env.example .env`.

Update `.env` before running migrations:

- Set `APP_SECRET_KEY` to a long random value.
- Set `DATABASE_URL` for your PostgreSQL instance. The bundled Docker service uses `postgresql://postgres:8001@localhost:5433/chatops`.
- Set `GEMINI_API_KEY` if you want to test chat, titles, voice, or embeddings.
- If the API or web app runs on a non-default port, set `FRONTEND_URL` in `.env` and export `NEXT_PUBLIC_API_URL` before starting the web app.

The web app runs at `http://localhost:3000` and the API runs at `http://localhost:8000`.

## Checks Before a Pull Request

Run the checks that match your change:

```bash
pnpm typecheck
pnpm --filter @chatops/api test
pnpm --filter @chatops/api test:integration
pnpm test:web
```

- API unit tests use Node's test runner.
- API integration tests need a reachable PostgreSQL database in `.env`. Each run creates and removes its own temporary schema.
- Playwright web tests start Next dev on `127.0.0.1:3100`. The tests use mocked API responses in the browser.

If your change affects the UI, update the screenshots in `docs/screenshots/` and the matching links in `README.md`.

## Coding Guidelines

- Match the existing TypeScript, React, and Express patterns in nearby files.
- Keep validation in Zod schemas on API routes.
- Do not edit SQL migrations that have already been applied. The migration runner checks checksums. Add a new numbered migration instead.
- Keep UI text clear and simple.
- Do not commit `.env` files, real API keys, personal data, or screenshots containing secrets.
- Keep pull requests focused. Describe what changed and which checks you ran.

## License

By contributing, you agree that your contributions are licensed under the MIT License in [LICENSE](LICENSE).
