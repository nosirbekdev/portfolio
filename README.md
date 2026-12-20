# Portfolio

Personal portfolio site with its own content API. Live: <https://nosirbek-portfolio.vercel.app/>

![screenshot](https://github.com/user-attachments/assets/c20f11f3-4bdc-4a2e-80b6-2dc788e2bc5f)

## Repository

A yarn 1 workspace driven by Turborepo:

| Path       | What it is                                                                 |
| ---------- | -------------------------------------------------------------------------- |
| `apps/web` | Next.js 14 (App Router), TypeScript, Tailwind CSS, shadcn/ui. Deployed on Vercel. |
| `apps/api` | NestJS 10, Prisma 5, PostgreSQL. Profile card, projects, experiences, contact form, admin and uploads, in uz / ru / en. |

Node 22 (see `.nvmrc`), yarn 1.22.

## Local development

```
yarn install
cp apps/api/.env.example apps/api/.env          # set JWT_SECRET (32+ chars) and ADMIN_PASSWORD
cp apps/web/.env.example apps/web/.env.local
yarn db:up                                      # PostgreSQL 16 in Docker on 127.0.0.1:5434
yarn workspace api prisma:deploy                # apply migrations
yarn workspace api db:seed                      # admin user from ADMIN_EMAIL / ADMIN_PASSWORD
yarn dev
```

- Site: http://localhost:3000
- API: http://localhost:4000/api/v1 (`PORT` in `apps/api/.env`)
- API docs: http://localhost:4000/api/docs (only when `NODE_ENV` is not `production`)
- Health: `/api/v1/health/live` (process) and `/api/v1/health/ready` (database)

`NODE_ENV` unset means production in the API; the example `.env` sets `development`.
`PROXY_SECRET` and `REVALIDATE_SECRET` / `WEB_REVALIDATE_SECRET` are optional locally;
when set, each pair must hold the same value in both apps.

## Checks

```
yarn workspace api typecheck   # includes test/
yarn workspace api lint
yarn workspace api test
yarn workspace api test:e2e    # needs the database; uses its own "e2e" schema
yarn workspace web lint
yarn workspace web build
```

`yarn build` / `yarn test` / `yarn test:e2e` run the same through Turborepo. CI
(`.github/workflows/ci.yml`) runs all of the above against a Postgres 16 service
and builds the API Docker image.

## Deploy

### Web (Vercel)

- Root Directory: `apps/web`, with "Include files outside of the Root Directory" enabled (yarn workspace lockfile).
- Node.js 22.x.
- Environment variables (see `apps/web/.env.example`):

| Variable              | Value                                                               |
| --------------------- | ------------------------------------------------------------------- |
| `API_URL`             | Public API base incl. prefix, e.g. `https://<api-host>/api/v1`. Server-side only. |
| `NEXT_PUBLIC_API_URL` | Same API as seen from the browser (contact form).                   |
| `REVALIDATE_SECRET`   | 32+ chars, equal to the API's `WEB_REVALIDATE_SECRET`.              |
| `PROXY_SECRET`        | 32+ chars, equal to the API's `PROXY_SECRET`. Never `NEXT_PUBLIC_`. |

The build does not need the API to be reachable: pages prerender without API
content and fill in on the first revalidation.

### API (Docker, e.g. Render)

`apps/api/Dockerfile` builds from the repository root:

```
docker build -f apps/api/Dockerfile -t portfolio-api .
```

The container runs `prisma migrate deploy` and then `node dist/main.js` as a
non-root user, listens on `PORT` (default 4000) and has a `HEALTHCHECK` on
`/api/v1/health/live`. `render.yaml` is a Render Blueprint for this image plus a
managed Postgres 16 database.

Environment variables (see `apps/api/.env.example`):

| Variable                   | Value                                                                       |
| -------------------------- | --------------------------------------------------------------------------- |
| `NODE_ENV`                 | `production`                                                                |
| `PORT`                     | Usually set by the host.                                                    |
| `DATABASE_URL`             | Postgres connection string.                                                 |
| `CORS_ORIGIN`              | Comma-separated list of every domain that serves the site, including extra `*.vercel.app` aliases. `*` is rejected. |
| `TRUST_PROXY`              | `true` behind the host's reverse proxy (rate limits are keyed on client IP). |
| `JWT_SECRET`               | 32+ random characters.                                                      |
| `PROXY_SECRET`             | Optional, 32+ chars, equal to `PROXY_SECRET` on Vercel.                     |
| `ACCESS_TOKEN_TTL_SECONDS` | Optional, default 900.                                                      |
| `REFRESH_TOKEN_TTL_DAYS`   | Optional, default 30.                                                       |
| `WEB_REVALIDATE_URL`       | `https://<site>/api/revalidate` (must be https in production). Set together with the secret, or neither. |
| `WEB_REVALIDATE_SECRET`    | 32+ chars, equal to `REVALIDATE_SECRET` on Vercel.                          |
| `TG_BOT_API`, `TG_CHAT_ID` | Optional, forwards contact messages to Telegram. Both or neither.           |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First deploy only: the admin user to create (password 12+ chars).      |

The image has no seed tooling and the host may have no shell, so the admin user is
created by the API itself: on the first deploy set `ADMIN_EMAIL` and
`ADMIN_PASSWORD`, and at startup the API creates that user if no user with that
email exists. It never changes an existing user's password, so once you can sign
in you may remove `ADMIN_PASSWORD`. To change the password later, run
`yarn workspace api db:seed` from a machine that can reach the database (that
also signs out every session of the admin).

Uploaded images are stored in Postgres, so the API needs no disk volume.
