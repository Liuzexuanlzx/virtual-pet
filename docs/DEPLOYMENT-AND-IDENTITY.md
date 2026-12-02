# Deployment, Capacity, and Identity Strategy

This document records the implemented account/save foundation and the remaining path from the course vertical slice to a low-cost public beta. Email magic links, GitHub OAuth scaffolding, signed sessions, CSRF protection, versioned cloud saves, short-lived WebSocket tickets, account export and account deletion are implemented. The operator still needs to configure the public origin, TLS, email/OAuth credentials, and either a persistent file volume or managed Postgres. Authoritative movement, moderation tooling, backups and production operations remain separate launch work.

## Decision Summary

- Host the Vite frontend as static files on Cloudflare Pages, Vercel Hobby, or an equivalent static host.
- Host the Node.js WebSocket service as a separate long-running process. GitHub Pages cannot run that server, and ordinary serverless HTTP functions do not provide durable WebSocket sessions.
- Keep the current deterministic simulation as the authoritative gameplay model. Do not put LLM agents in the frame loop.
- Email magic-link and GitHub OAuth are implemented. Do not add a custom password store.
- Store only a small profile row and versioned pet/world state rows in managed Postgres when `DATABASE_URL` is configured. Browser-local guest state remains the default until sign-in, and is migrated on first authenticated save.
- Start with one region and an invite-only beta. The protocol test passed at 64 synthetic clients, but the public beta target should remain 30 to 50 concurrent real browsers until a browser-rendering soak test passes.

## How A Player Enters

The intended public flow is:

1. The player opens a public site such as `https://play.example.com`.
2. The player navigates to `/world`, or to the site root and then chooses the shared world.
3. The player enters a nickname and optional pet customization.
4. The browser loads the 3D world and connects to `wss://world.example.com/world`.
5. The player appears in the single shared meadow. No room code or host action is required.
6. Settings offers email magic-link and optional GitHub sign-in; guest entry remains available for fast demos unless `AUTH_REQUIRED_FOR_WORLD=true`.

The frontend must be built with the WebSocket URL configured at build time:

```text
VITE_WORLD_SERVER_URL=wss://world.example.com/world
```

If the value omits a scheme, the client normalizes an HTTPS host to WSS. An explicit `wss://` value is safer in production.

## Recommended Deployment Topology

```text
Browser
  ├─ static HTML / JS / GLB assets ──> Cloudflare Pages or Vercel
  └─ persistent WSS connection ─────> Node world server
                                          ├─ presence and interest management
                                          ├─ chat and interaction validation
                                          ├─ /health and /metrics
                                          └─ future auth ticket verification

Optional next step:
  Node world server ──server-only writes──> managed Postgres
  Browser ──OAuth callback──> Auth service
```

### Frontend choices

| Option | Fit | Notes |
|---|---|---|
| Cloudflare Pages | Recommended | Strong static delivery and a generous low-cost path for Vite assets. Keep WebSocket traffic on the separate world service. |
| Vercel Hobby | Recommended alternative | Good Git integration and static delivery. Do not try to keep the world socket inside an ordinary serverless function. |
| GitHub Pages | Demo only | Works for static assets, but `/world` needs a hash route or an SPA fallback. It cannot host the Node WebSocket process. |
| One small VPS | Best control | Can serve both the static build and WebSocket process behind Caddy or Nginx. More maintenance responsibility. |

### WebSocket service choices

| Option | Fit | Notes |
|---|---|---|
| Fly.io machine | Recommended | A persistent machine model fits one authoritative Node process. Pin one region for the first beta. |
| Railway | Good prototype fit | Simple deploy flow; confirm current free/hobby limits and sleep behavior before launch. |
| Render | Good prototype fit | Use a web service, not a static site or serverless function. Watch cold-start and plan limits. |
| Small VPS | Best cost predictability at small scale | Use a process supervisor, TLS reverse proxy, logs, and automated restarts. |

Free tiers can sleep, cold-start, throttle CPU, or limit bandwidth. The public entry screen and the world server should therefore show a clear reconnect state rather than implying guaranteed uptime.

## Capacity Guidance

The server has a configurable hard cap of 64 sockets through `WORLD_MAX_CLIENTS=64`. That cap is a safety limit, not a promise that 64 full rendering clients will be smooth on every device or host.

### Measured protocol evidence

The automated load test uses synthetic clients in three distant interest groups. It sends an initial full presence packet and then a second update that must use the compact delta path.

| Clients | Visible peers per client | Presence deltas observed | Packets dropped | Slow clients closed |
|---:|---|---:|---:|---:|
| 24 | 7 | 248 | 0 | 0 |
| 48 | 15 | 720 | 0 | 0 |
| 64 | 21 or 20 | 1302 | 0 | 0 |

These results show that the current Node event loop, interest filtering, snapshot/delta protocol, and backpressure checks handled the 64-client hard cap in a short synthetic run. They do not measure GPU load, browser memory, animation cost, mobile thermals, or a long-running network soak.

### Recommended public limits

- Invite-only alpha: 24 concurrent players.
- Early public beta: 30 to 50 concurrent players, one region.
- Do not raise the public cap to 64 until a 30-minute real-browser soak passes with representative desktop and mobile hardware.
- Alert before sustained CPU, heap, event-loop delay, packet drops, slow-client closures, or reconnect rate approach the tested envelope.

Interest queries now use same-zone sets plus cells sized from the 42m radius. At 64 players the index reduced the average candidate set to about 27; at 192 synthetic clients it averaged 80.3 candidates instead of scanning all 192 sessions. Exact distance checks still preserve correctness, and transparent sharding remains separate future work.

## Stability Controls

Already implemented:

- WebSocket ping/pong heartbeat and stale-session cleanup.
- Maximum message size and per-connection message-rate limits.
- Packet normalization and world-boundary checks.
- Same-zone or 42 m interest filtering.
- Full presence on first observation, compact deltas afterward, and full-state recovery requests.
- Stale packet rejection and remote interpolation.
- Slow-client backpressure detection, droppable packet handling, and queue telemetry.
- Exponential reconnect with jitter and a visible connection state.
- `/health` and `/metrics` JSON with population, zones, uptime, traffic, drops, and closed slow clients.
- CI checks for English-only repository content, lint, data contracts, production build, assets, and server load behavior.

Before exposing the beta publicly, add:

- Origin allow-listing for the WebSocket upgrade request.
- Per-IP connection and handshake limits in addition to per-socket message limits.
- Structured logs with request or session correlation, retention, and alert rules.
- Three retained 30-minute browser soak reports, a reconnect-storm test, and a server-restart recovery test.
- A rollback procedure pinned to a known Git commit, collision-manifest checksum and database snapshot.
- Staffed moderation coverage, appeal response targets and jurisdiction-specific retention.

The largest remaining gameplay risk is dynamic-body authority. The server now bounds speed and teleport distance, rejects unknown zones and resolves movement against a generated static-collision manifest with client correction. Full dynamic player/pet physics and replayable movement commands remain future work, so public multiplayer should stay invite-only until those are added.

The server now applies player/pet speed envelopes, same-zone teleport rejection, zone-change travel cooldowns and authoritative correction packets. `/health` returns JSON readiness/configuration and `/metrics` exposes Prometheus text counters and gauges for clients, presence, interest selection, movement corrections, backpressure and telemetry.

## Identity And User Data

### Recommended identity layer

Use GitHub OAuth through a managed authentication provider:

- Auth.js with a server-side session adapter; or
- Supabase Auth with GitHub as the OAuth provider.

Do not build password registration, password reset, password hashing, or email verification in this repository. Those features add security and support burden without improving the course prototype.

The stable account key should be the provider subject, not a nickname. Store a local user UUID and a unique provider/subject pair. Never use a display name as a primary key.

### Recommended low-cost data model

```text
profiles
  id                 uuid primary key
  auth_provider      text
  provider_subject   text unique
  display_name       text
  avatar_url         text nullable
  created_at         timestamptz
  updated_at         timestamptz

pet_states
  user_id            uuid primary key references profiles
  pet_custom         jsonb
  care_state         jsonb
  schema_version     integer
  updated_at         timestamptz

world_saves
  user_id            uuid primary key references profiles
  discovery_state    jsonb
  preferences        jsonb
  schema_version     integer
  updated_at         timestamptz
```

The payload is small. A profile plus pet appearance, care state, discovery progress, and preferences is typically a few kilobytes, not a media library. At this stage, do not accept user image uploads, arbitrary files, or large chat histories. Those create storage, moderation, privacy, and backup costs that are unnecessary for the core experience.

Supabase or Neon Postgres are sensible low-cost starting points. Use server-only writes from an API route or world service. If the browser is ever allowed to query the database directly, every table and storage bucket must have row-level security policies and tests proving cross-user isolation.

### Session and WebSocket authentication

The current session ID remains a browser-generated multiplayer identifier for guests. A signed-in account additionally receives a short-lived HMAC WebSocket ticket, and the server binds the presence session to the authenticated account.

The next implementation should use this flow:

1. The browser signs in with GitHub through the auth provider.
2. The provider sets an HTTP-only, secure, same-site session cookie on the application domain.
3. A small authenticated endpoint issues a short-lived, signed world ticket bound to the user UUID and a nonce.
4. The browser opens the WebSocket and presents the ticket during the upgrade or in the first authenticated packet.
5. The world server verifies the ticket signature, expiry, nonce, and origin before accepting presence.
6. The server derives private user identity from the verified ticket. Public presence contains only the display name, avatar, pet appearance, and gameplay state.

If the static frontend and WebSocket server are on different sites, use the short-lived ticket rather than relying on third-party cookie delivery.

### Saving strategy

- `localStorage` remains the guest cache.
- When signed in, the server copy is loaded first and is canonical for cross-device saves.
- The first authenticated save migrates an existing guest save if the account has no save.
- Subsequent changes use a debounced authenticated `PUT /api/save` with revision checks; stale writes receive `409` and preserve a local conflict backup.
- Account export, account deletion and session revocation endpoints are implemented.
- Do not log chat bodies, OAuth tokens, session cookies, magic-link tokens, or full save payloads in application logs.

## MENTIS-Style Multi-Agent Simulation Decision

Recommendation: **do not make an LLM multi-agent system the authoritative runtime simulation.**

MENTIS is not a sufficiently specific canonical implementation target to copy directly, and related multi-agent systems are usually optimized for reasoning, tool use, or narrative rather than deterministic multiplayer physics. Replacing movement, collisions, pets, or interaction state with per-frame agents would add:

- inference latency and recurring token cost;
- nondeterministic state that is hard to reconcile between players;
- larger failure surfaces when a model or provider is slow or unavailable;
- weak guarantees for collision, rate limits, and anti-cheat;
- difficult replay, rollback, testing, and debugging.

The better runtime shape is deterministic first:

```text
input
  -> deterministic movement / animation / state machines
  -> validated world events
  -> full snapshot + delta replication
  -> render

optional, asynchronous:
  world events -> cached narrative agent service -> validated structured text or goals
                                                        |
                                                        +-> safe UI, dialogue, quests
```

Appropriate uses for agent systems are non-authoritative and off the critical frame path:

- multi-agent code review, test generation, documentation, and maintenance work in the development environment;
- offline generation of quests, resident biographies, seasonal events, or dialogue trees;
- slow-tick, cached NPC narrative decisions that return validated JSON and have a deterministic fallback;
- player memory summaries used for flavor text, never for physics or collision authority.

This gives the project the useful part of multi-agent design without sacrificing responsiveness, fairness, or multiplayer reproducibility.

## Rollout Plan

### Phase 0: Invite-only course demo

- Static frontend plus one WebSocket process.
- Guest nickname and browser-local saves.
- 24-player cap, one region, explicit operator-run window.
- Health checks, logs, and manual restart procedure.

### Phase 1: Low-cost public beta

- GitHub OAuth and managed Postgres.
- 30 to 50 concurrent browser target with a configurable safety cap.
- Authenticated WebSocket tickets, origin allow-list, abuse controls, and basic moderation.
- Automated daily database backup and account export/deletion.

### Phase 2: Scaling work

- Add full dynamic-body authority and replayable movement commands on top of the current static-collision correction layer.
- Extend the in-process interest index across shards or processes if measured capacity requires it.
- Add binary or quantized snapshots and priority scheduling.
- Add transparent zone assignment and horizontal sharding only after the single-process beta is stable.

The project should not pay for a complex multi-agent runtime or a large database tier before these measured bottlenecks exist.
