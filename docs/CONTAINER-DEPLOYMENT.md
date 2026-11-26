# Container Deployment

This repository includes a small two-service topology for staging:

- `web`: Nginx serving the production Vite build.
- `world`: the Node WebSocket server.
- Nginx proxies `/world`, `/api`, `/health` and `/metrics` to the world service.
- The world service stores account and cloud-save data in a named volume by default, or in Postgres when `DATABASE_URL` is configured.

## Start

```bash
docker compose up --build
```

Open `http://localhost:8080/`. The default Compose profile runs in local development auth mode, so Settings returns a sign-in link directly instead of sending email.

Create a local `.env` for operator secrets:

```bash
AUTH_SECRET=replace-with-a-long-random-secret
AUTH_PUBLIC_ORIGIN=http://localhost:8080
AUTH_DEV_MODE=false
AUTH_COOKIE_SECURE=false
RESEND_API_KEY=
AUTH_EMAIL_FROM=Virtual Pet <login@example.com>
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GITHUB_REDIRECT_URI=http://localhost:8080/api/auth/github/callback
```

For an HTTPS staging deployment, set `AUTH_PUBLIC_ORIGIN` to the public HTTPS origin and `AUTH_COOKIE_SECURE=true`.

The production build defaults its WebSocket URL to the current origin's `/world` path, so no public hostname is baked into the client. TLS should terminate at a load balancer or managed reverse proxy in front of port 8080.

## Health And Metrics

- `GET /health`: JSON readiness and limits.
- `GET /metrics`: Prometheus text metrics, including account and authentication counters.
- `GET /api/auth/session`: account session and provider discovery.
- `GET /api/save`: authenticated cloud-save read.
- `GET /world`: WebSocket upgrade endpoint.

The Compose health check waits for the world server before starting the web proxy.

## Limits And Scaling

- The default player cap is 64.
- Each client receives at most 20 nearest sessions inside the 42 m interest radius.
- The current process retains live world presence in memory, so do not run multiple independent replicas without sticky routing or a shared world coordinator.
- Accounts and saves can use the file-backed volume for a single-process staging deployment. Use managed Postgres before running multiple authenticated replicas.
- Server-side movement envelopes, chat/interaction cooldowns and backpressure are active.
- Full collision simulation, prediction/reconciliation and multi-region sharding remain future work.

## Deployment Caveats

The Docker files are configuration artifacts. Run image builds and Compose health checks in the target CI before production use. A public deployment still needs domain ownership, TLS, managed secrets, a verified email sender or GitHub OAuth app, managed Postgres for multi-replica saves, error tracking, uptime alerts, backup policy and privacy/legal review.
