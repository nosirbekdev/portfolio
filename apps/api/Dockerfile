# syntax=docker/dockerfile:1
# Portfolio API image. Build from the repository root (the yarn workspace root):
#   docker build -f apps/api/Dockerfile -t portfolio-api .

ARG NODE_IMAGE=node:22-alpine

# ---- build: all dependencies, compile TypeScript, generate the Prisma client ----
FROM ${NODE_IMAGE} AS build
# Prisma's query and schema engines need OpenSSL on Alpine.
RUN apk add --no-cache openssl
WORKDIR /app

# Only the api workspace is present, so only its dependency tree is installed.
COPY package.json yarn.lock ./
COPY apps/api/package.json apps/api/
# A long network timeout: the @turbo/* platform binaries are large and slow to fetch.
RUN yarn install --frozen-lockfile --non-interactive --network-timeout 600000 && yarn cache clean

COPY apps/api/ apps/api/
RUN yarn workspace api build

# ---- deps: production dependencies only (includes the prisma CLI for migrate deploy) ----
FROM ${NODE_IMAGE} AS deps
RUN apk add --no-cache openssl
WORKDIR /app
COPY package.json yarn.lock ./
COPY apps/api/package.json apps/api/
COPY apps/api/prisma/schema.prisma apps/api/prisma/
RUN yarn install --frozen-lockfile --production --non-interactive --network-timeout 600000 \
 && node_modules/.bin/prisma generate --schema apps/api/prisma/schema.prisma \
 && yarn cache clean

# ---- runtime ----
FROM ${NODE_IMAGE} AS runtime
RUN apk add --no-cache openssl tini
ENV NODE_ENV=production \
    PORT=4000 \
    PATH=/app/node_modules/.bin:$PATH
WORKDIR /app

COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --from=deps --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/apps/api/package.json ./apps/api/package.json
COPY --from=build --chown=node:node /app/apps/api/dist ./apps/api/dist
COPY --from=build --chown=node:node /app/apps/api/prisma ./apps/api/prisma

WORKDIR /app/apps/api
USER node
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/api/v1/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/sbin/tini", "--"]
# Apply pending migrations, then start. exec keeps node as tini's direct child for signals.
CMD ["sh", "-c", "prisma migrate deploy && exec node dist/main.js"]
