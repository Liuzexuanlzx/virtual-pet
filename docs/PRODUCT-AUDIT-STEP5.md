# Step 5 Product Audit

Assessment date: 2026-12-01

This is an evidence-based audit of the invite-only staging candidate. It separates implemented behavior from operator work that cannot be proven in a local browser test.

## Release Decision

The correct label is **production-inspired course vertical slice / invite-only staging candidate**. It is not yet a public commercial MMO.

The application now has a narrow, testable release boundary:

- one playable client shell with no external runtime CDN dependency;
- one visible WebGL viewport per route;
- email/GitHub identity without stored passwords;
- versioned cloud saves with export, deletion and conflict handling;
- server-authoritative speed, zone and static-collision resolution backed by a generated world collision manifest;
- an operator-only moderation queue with appeal, mute, kick, ban and sanction-revocation flows;
- refresh continuity for identity, zone, position, view mode, waypoint, selection and shared challenge;
- production-preview frame-tail evidence plus a 30-minute soak harness;
- explicit accessibility, backup, restore-drill and rollback checks.

Remaining launch blockers are operator and live-service systems: managed database restore/failover proof, real iOS/Android and WebKit evidence, external error tracking, staffing and response-time commitments.

## Acceptance Matrix

| Area | Status | Evidence | Remaining gap |
|---|---|---|---|
| TypeScript/build/assets | Pass | `npm run verify` | None for the course build |
| Windows/macOS | Pass | CI portability matrix | Browser smoke is Linux-only |
| Mobile layout/touch | Pass | `smoke:mobile`, `acceptance:devices` | Chromium emulation only; real-device evidence still required |
| One WebGL viewport | Pass | `smoke:renderer` | External Scene Lab iframe remains a separate context by design |
| No runtime CDN | Pass | `check:runtime` after build | Scene Lab is a prototype archive, not a gameplay route |
| Account and cloud save | Pass locally | `smoke:auth`, `smoke:account` | Operator must run against staging TLS and managed DB |
| Account export/deletion | Pass | Settings/UI and auth service | Legal retention review still required |
| Multiplayer interest filtering | Pass | `smoke:load` 64/192 clients | Browser-level cross-zone soak remains limited |
| Reconnect and session continuity | Pass locally | `smoke:session`, `smoke:ws-policy` | Long mobile-background soak remains an operator run |
| Authoritative movement/collision | Pass locally | generated collision map, static/dynamic separation, vertical envelope, `smoke:movement` | Replayable command simulation and moving-prop physics remain future work |
| Frame-tail performance | Pass | production-preview `smoke:performance` | Real low-end device matrix remains required |
| Long-run stability | Harness ready | `npm run soak` defaults to 30 minutes | Requires three operator evidence runs |
| Moderation | Pass locally | queue, appeal, mute/kick/ban, revocation, `smoke:moderation` | Staffing, published response times and legal review remain operational work |
| Accessibility | Pass automated slice | focus, map zoom/filter controls, SR summaries, chat live region, reduced motion, color-safe cues | Manual VoiceOver/NVDA and platform audit still required |
| Backup/rollback | Pass locally | `db:backup`, `db:restore-drill`, `ROLLBACK-RUNBOOK.md` | Managed Postgres failover must be exercised by an operator |

## High-Risk Findings

### Resolved in-repo — Server moderation evidence

Signed-in reports now enter a bounded moderation queue. Moderators listed in `MODERATOR_EMAILS` can resolve, dismiss, reopen, mute, kick, or ban a reported identity; appeals and every action remain attached to the evidence record. The world server refreshes active sanctions and enforces them on presence/chat without trusting client state. `smoke:moderation` covers the complete path.

The remaining gaps are account-backed persistent sanction identity (the current long-lived sanction matches the meadow display name), staffing, response-time commitments, appeal policy, jurisdiction-specific retention, and incident escalation.

### Partial — Managed operational recovery

File-mode backup and restore drills are automated with hashes and record counts. Postgres backup and restore wrappers use `pg_dump`/`pg_restore`; a restore is deliberately skipped unless `RESTORE_DATABASE_URL` names a scratch database. Managed point-in-time recovery, cross-region failover and credentials are still operator-owned evidence.

Use [ROLLBACK-RUNBOOK.md](ROLLBACK-RUNBOOK.md) before every staging release.

### P1 — Real-device evidence

`acceptance:devices` automates iPhone/Android Chromium emulation, orientation changes, touch-target sizing, map zoom/filter access and focus-return rendering. It also verifies operator evidence through `DEVICE_EVIDENCE_PATH`; it does not pretend that emulation is a real-device pass. See [DEVICE-ACCEPTANCE.md](DEVICE-ACCEPTANCE.md).

### P1 — Scene transition model

The world keeps one environment scene resident and moves the player between zones. It is stable for the current 27-zone course world, but it is not streamed HLOD or shard-level scene loading. Capacity work should follow measured interest-query and memory data.

## Implemented In This Audit

- `world:collision-map` exports 549 static colliders, 27 zones and walkable bridge/dock/platform surfaces for server validation.
- The server rejects unknown zones, clamps speed, resolves static overlap, validates legal teleports and emits reasoned correction packets.
- Jump input now has Coyote Time, input buffering, variable height, landing squash feedback and raised-surface step limits; `smoke:movement-feel` covers each path.
- A navigation grid supplies A* long-distance routes and separation steering for residents and exploring pets.
- The map supports zoom, drag-pan, layer filters, live challenge position, accessible controls and a screen-reader position summary.
- Refresh continuity restores the same guest/account identity, safe position, zone, view mode, waypoint, selection, seated anchor and active challenge; reconnect returns to the live WebSocket.
- World startup now has a timeout and recoverable failure surface with an in-place retry; `smoke:loading` forces the failure path.
- Settings includes local/account report history, report progress and appeals.
- Color-safe cues supplement hue with shape and outline changes.
- `smoke:renderer` verifies Home, Customize and World entry mount one visible 3D viewport.
- WebSocket close policy stops reconnecting on 1008 and 4001; normal network failures reconnect with bounded backoff.
- `npm run soak` samples memory, frame rate and transport recovery across forced offline/online cycles.

## Operator Sign-Off Checklist

- [ ] Confirm the production origin, TLS, cookies and WSS path.
- [ ] Configure at least one real `MODERATOR_EMAILS` operator and publish response expectations.
- [ ] Verify email sender/OAuth callback in the target environment.
- [ ] Run `npm run db:backup`, then `BACKUP_PATH=... RESTORE_DATABASE_URL=... npm run db:restore-drill` against a scratch managed database.
- [ ] Run a failed-release rollback using `ROLLBACK-RUNBOOK.md`.
- [ ] Run three 30-minute `npm run soak` sessions and retain their JSON reports.
- [ ] Complete one real iPhone Safari and one real Android Chrome session, then verify the evidence file with `DEVICE_EVIDENCE_PATH=... npm run acceptance:devices`.
- [ ] Complete a screen-reader pass for Home, World entry, map and chat with VoiceOver and NVDA.
- [ ] Review privacy, report retention, deletion, appeals and support copy for the operating jurisdiction.
