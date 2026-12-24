FROM node:24-bookworm-slim

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/ai-core/package.json packages/ai-core/package.json

RUN pnpm install --frozen-lockfile --filter @chatops/api...

COPY tsconfig.base.json ./
COPY packages/ai-core packages/ai-core
COPY apps/api apps/api

RUN pnpm --filter @chatops/ai-core build && pnpm --filter @chatops/api build

ENV NODE_ENV=production
EXPOSE 8000

CMD ["node", "apps/api/dist/server.js"]
