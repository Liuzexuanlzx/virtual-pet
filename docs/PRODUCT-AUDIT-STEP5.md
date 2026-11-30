# Step 5 Product Audit

Assessment date: 2026-11-30

This is an evidence-based audit of the invite-only staging candidate. It separates implemented behavior from operator work that cannot be proven in a local browser test.

## Release Decision

The correct label is **production-inspired course vertical slice / invite-only staging candidate**. It is not yet a public commercial MMO.

The application now has a narrow, testable release boundary:

- one playable client shell with no external runtime CDN dependency;
- one visible WebGL viewport per route;
- email/GitHub identity without stored passwords;
- versioned cloud saves with export, deletion and conflict handling;
- WebSocket interest filtering, interaction locks, rate limits and bounded reconnect;
- production-preview frame-tail evidence;
- explicit accessibility and rollback checks.

Remaining launch blockers are operator and live-service systems: moderation staffing and evidence workflow, managed database backup/restore drills, real iOS/Android and WebKit evidence, external error tracking, and server-authoritative movement/collision.

## Acceptance Matrix

| Area | Status | Evidence | Remaining gap |
|---|---|---|---|
| TypeScript/build/assets | Pass | `npm run verify` | None for the course build |
| Windows/macOS | Pass | CI portability matrix | Browser smoke is Linux-only |
| Mobile layout/touch | Pass | `smoke:mobile` | Chromium emulation only; no real iOS/Android |
| One WebGL viewport | Pass | `smoke:renderer` | External Scene Lab iframe remains a separate context by design |
| No runtime CDN | Pass | `check:runtime` after build | Scene Lab is a prototype archive, not a gameplay route |
| Account and cloud save | Pass locally | `smoke:auth`, `smoke:account` | Operator must run against staging TLS and managed DB |
| Account export/deletion | Pass | Settings/UI and auth service | Legal retention review still required |
| Multiplayer interest filtering | Pass | `smoke:load` 64/192 clients | Browser-level cross-zone soak remains limited |
| Reconnect policy | Pass | `smoke:ws-policy` | Long network partition and mobile background soak remain limited |
| Frame-tail performance | Pass | production-preview `smoke:performance` | Real low-end device matrix remains required |
| Moderation | Partial | local hide controls plus CSRF-protected `POST /api/reports` audit evidence | No operator queue, mute/kick/ban workflow or appeal process |
| Accessibility | Partial | focus rings, map focus trap, chat live region, reduced motion | Manual screen-reader and platform audit still required |
| Backup/rollback | Partial | `ROLLBACK-RUNBOOK.md` | No automated restore drill or managed-DB failover proof |

## High-Risk Findings

### P0 — Server moderation evidence

Report submissions from signed-in users now write a bounded evidence record to the existing audit store. Guest reports remain local. Chat is transported but not persisted, and there is no moderation queue, appeal path, mute, kick or ban operator flow. This is acceptable for a private course demo but not for an open public space.

Next staging fix: add an operator-only queue and server-enforced mute/kick/ban controls around the report evidence now being stored.

### P0 — Managed operational recovery

File mode is single-process only. Postgres is supported, but backup restore, point-in-time recovery, database failover and release rollback have not been exercised against a managed service.

Use [ROLLBACK-RUNBOOK.md](ROLLBACK-RUNBOOK.md) before any staging release.

### P1 — Real-device evidence

The mobile smoke test proves responsive layout, safe-area controls, touch targets, touch movement and jump in Chromium. It does not prove iOS Safari, Android Chrome, thermal behavior, memory pressure or real GPU compatibility.

### P1 — Scene transition model

The world keeps one environment scene resident and teleports the player between zones. This is stable for the current 27-zone course world, but it is not streamed HLOD or shard-level scene loading. Capacity work should be based on measured interest-query and memory data before adding sharding.

## Implemented In This Audit

- `check:runtime` verifies every production HTML file and Scene Lab vendor asset uses local runtime files.
- `smoke:renderer` verifies Home, Customize and World entry mount one visible 3D viewport.
- Scene Lab uses local Three r160/GSAP vendor copies in dev and production.
- WebSocket close policy stops reconnecting on 1008 and 4001; normal network failures still reconnect with backoff.
- Map dialogs trap focus, restore focus and close with Escape.
- Chat has a polite live region, keyboard-visible hide controls and improved contrast.
- The world reads system `prefers-reduced-motion`; CSS animation reduction remains global.
- Performance samples now come from the app's own 12-second render loop on a production preview.

## Operator Sign-Off Checklist

- [ ] Confirm the production origin, TLS, cookies and WSS path.
- [ ] Verify email sender/OAuth callback in the target environment.
- [ ] Run a restore drill from the managed database backup.
- [ ] Run a failed-release rollback using `ROLLBACK-RUNBOOK.md`.
- [ ] Run three 30-minute browser soak sessions with memory and reconnect checks.
- [ ] Complete one real iPhone Safari and one real Android Chrome session.
- [ ] Complete a screen-reader pass for Home, World entry, map and chat.
- [ ] Staff a moderation queue and publish response expectations.
- [ ] Review privacy, retention, deletion and support copy for the operating jurisdiction.
