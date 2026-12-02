# Build context = repository root:  docker build -f infra/Dockerfile .
# Targets: `app` (Next.js server) and `migrate` (one-shot Drizzle migrator).

FROM node:24-alpine AS base
RUN npm install -g pnpm@11.4.0
WORKDIR /repo

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY src/fe/package.json src/fe/
COPY src/be/package.json src/be/
COPY src/db/package.json src/db/
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY tsconfig.base.json ./
COPY src ./src
ENV NEXT_OUTPUT=standalone \
    NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @tcoffee/fe build

# One-shot job: applies pending migrations, then exits. App starts only after it succeeds.
# Installs production deps of @tcoffee/db only (drizzle-orm + postgres), not the whole workspace.
FROM base AS migrate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY src/db/package.json src/db/
RUN pnpm install --frozen-lockfile --prod --filter @tcoffee/db
COPY src/db ./src/db
ENV NODE_ENV=production
CMD ["node", "src/db/scripts/migrate.mjs"]

FROM node:24-alpine AS app
WORKDIR /app
ENV NODE_ENV=production \
    TZ=UTC \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
# outputFileTracingRoot = repo root, so the standalone tree mirrors the repo layout.
COPY --from=build --chown=app:app /repo/src/fe/.next/standalone ./
COPY --from=build --chown=app:app /repo/src/fe/.next/static ./src/fe/.next/static
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1
CMD ["node", "src/fe/server.js"]
