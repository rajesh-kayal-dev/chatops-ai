FROM node:24-bookworm-slim

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/ai-core/package.json packages/ai-core/package.json

RUN pnpm install --frozen-lockfile --filter @chatops/web...

COPY tsconfig.base.json ./
COPY packages/ai-core packages/ai-core
COPY apps/web apps/web

ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
RUN pnpm --filter @chatops/web build

ENV NODE_ENV=production
EXPOSE 3000

CMD ["pnpm", "--filter", "@chatops/web", "start", "--", "-H", "0.0.0.0", "-p", "3000"]
