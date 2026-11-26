# Container Deployment

This repository includes a small two-service topology for staging:

- `web`: Nginx serving the production Vite build.
- `world`: the Node WebSocket server.
- Nginx proxies `/world`, `/health` and `/metrics` to the world service.

## Start

```bash
docker compose up --build
```

Open `http://localhost:8080/`.

The production build defaults its WebSocket URL to the current origin's `/world` path, so no public hostname is baked into the client. TLS should terminate at a load balancer or managed reverse proxy in front of port 8080.

## Health And Metrics

- `GET /health`: JSON readiness and limits.
- `GET /metrics`: Prometheus text metrics.
- `GET /world`: WebSocket upgrade endpoint.

The Compose health check waits for the world server before starting the web proxy.

## Limits And Scaling

- The default player cap is 64.
- Each client receives at most 20 nearest sessions inside the 42 m interest radius.
- The current process retains world state in memory, so do not run multiple independent replicas without sticky routing or a shared world coordinator.
- Server-side movement envelopes, chat/interaction cooldowns and backpressure are active.
- Full collision simulation, prediction/reconciliation and multi-region sharding remain future work.

## Deployment Caveats

The Docker files are configuration artifacts. Run image builds and Compose health checks in the target CI before production use. A public deployment still needs domain ownership, TLS, managed secrets, error tracking, uptime alerts, backup policy and privacy/legal review.
