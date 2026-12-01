# Commercial Gap Audit

Assessment date: 2026-11-26

This is a deliberately critical comparison against a small commercial multiplayer pet game, not against a AAA console title. The project has improved enough that the comparison is now meaningful, but the remaining gap is still broad rather than isolated to one feature.

## Current Position

The project now has a coherent vertical slice:

- one shared multiplayer world;
- care state carried from Home to World;
- all 10 Home pet identities preserved in World;
- seven movement styles and a shared action library;
- static and dynamic collision separation;
- 236 collidable world objects;
- wind, leaves, clouds, shore foam, ripples, and weather;
- curated CC0 Poly Haven hero props with selective 1K/2K PBR textures and procedural fallbacks;
- Meshopt-compressed assets, cached static shadows, adaptive actor detail, 20-session visual caps, background-tab throttling, and a real 4K capture path;
- versioned local saves with export/import/deletion, cross-tab sync and a persisted first-session goal path;
- server movement envelopes, authoritative correction packets, guest-name protection and Prometheus metrics;
- automated visual, browser, networking, and load tests.

That is stronger than a typical course prototype. It is still not a maintainable public commercial service because public identity/database operations, moderation, live operations, production content, and device-performance evidence are not fully verified.

## Gap Matrix

| Area | Current prototype | Commercial bar | Gap |
|---|---|---|---|
| Pet identity continuity | All 10 Home species use the same model and accessory placement in World | Same avatar asset, exact animation retargeting, cosmetics and ownership across all game modes | Small to medium |
| Pet animation | Procedural gait library with visible action states | Authored skeletons, animation blend spaces, facial controls, turn/stop/land transitions, contact IK | Large |
| Character art | Generated low-poly meshes with runtime micro-normals | Hand-authored silhouettes, UV/PBR sets, fur cards or shells, cloth, authored LODs | Very large |
| World art | Improved procedural set plus selected CC0 1K PBR hero props | Authored modular kits, consistent texel density, decals, set dressing passes, LOD/impostors | Large to very large |
| Water | Animated PBR ripples, roughness, foam and expanding rings | Screen-space or planar reflections, refraction/depth absorption, flow maps, shoreline interaction | Large |
| Wind | Animated foliage shader plus bounded falling-leaf gusts | Layered wind fields, vegetation response, debris, cloth, audio synchronization | Medium to large |
| Collision | 2D capsules/circles, static grid and multi-pass separation | Capsule sweep, height fields, slopes, step/seat support, dynamic prop response, server validation | Large |
| Navigation | Steering probes and obstacle push-out | NavMesh/flow field, dynamic obstacles, formation and recovery behavior | Large |
| Multiplayer | Bucketed interest index, delta packets, 64-client cap | Authoritative movement, tick budget, prediction/reconciliation, anti-cheat, spatial sharding | Large |
| Identity | Email/GitHub account foundation and signed WebSocket tickets; guest UUID fallback | Verified provider accounts, managed sessions, abuse controls, support workflows | Medium |
| Persistence | Versioned cloud saves, conflict detection, export/deletion, file/Postgres adapter | Backup/restore exercises, database operations, privacy review, multi-region resilience | Medium |
| Safety | Local block/report records | Server evidence, moderation queue, mute/kick/ban, audit retention, appeals | Very large |
| Deployment | Local Vite + Node service | Public staging/production domains, TLS, health checks, rollback and incident process | Large |
| Observability | `/health`, counters and local smoke metrics | Error tracking, latency alerts, RUM, dashboards, feature flags and kill switches | Large |
| Performance | Roughly 44-50 FPS on the M5 Metal test path with graded Lambert/PBR materials, bounded foliage/transparency/actors and a 64-client protocol test | Sustained real-device p50/p95 budgets, memory ceilings and long multi-client soak | Large to very large |
| Accessibility | Reduced-motion mode, keyboard and mobile controls | Complete focus management, screen-reader semantics, remapping, captions, contrast and cognitive-load audit | Large |
| Content | 20 procedural zones and one shared activity | Authored quests, seasonal events, social goals and long-term progression | Very large |
| Live operations | None | Analytics, experiments, customer support, content cadence and legal/compliance work | Very large |

## What Is Commercially Credible Now

- The Home-to-World state continuity is a real product idea, not just a technical demo.
- Species identity now survives the transition instead of collapsing into four generic rigs.
- The server's bucketed interest index is a sensible foundation for higher population.
- The external-asset intake now has provenance, license, embedded-texture, compression and size gates rather than ad hoc downloads.
- Asset compression, background-tab throttling and build hygiene show production-minded engineering.
- The test suite covers visual silhouettes, collision, networking, external props, compression, 4K output and common regressions.

## What Still Prevents A Commercial Claim

### Severity A: cannot launch safely

1. No public deployment, operational ownership, or production TLS setup.
2. Account and cloud-save code exists locally, but public email/OAuth/TLS and managed database failover are not yet verified.
3. Server authority now covers speed, zones, static collision, dynamic actor separation and vertical jump envelopes; moving-prop physics and replayable movement commands remain future work.
4. The moderation queue and sanctions are implemented, but staffing, published response times, appeals policy and legal retention remain operational work.
5. Device-emulation and 30-minute soak harnesses exist, but real-device thermal/memory and three retained soak reports are still required.
6. Account deletion and export exist; privacy review, parental controls and support process remain open.

### Severity B: visibly below paid quality

1. Pet motion is intentionally procedural rather than per-species skeletal animation.
2. Character faces, hands, fur and clothing remain far below authored commercial assets.
3. Terrain is mostly flat and collision does not support slopes or seats.
4. Water does not reflect the world or refract submerged geometry.
5. Hero props now have authored PBR detail, but most of the world still reveals procedural assembly at close range.
6. Trees, foliage and character LODs are not production-ready.
7. No authored quests, social progression, daily cadence, or memorable NPC narrative.

### Severity C: commercial operations

1. No analytics funnel, retention instrumentation, experiments, or customer segmentation.
2. No content pipeline for artists and designers outside code.
3. No customer-support staffing, moderation coverage, incident response, legal review, or regional policy.
4. No sharding, multi-region operation, managed database failover, or externally witnessed disaster-recovery evidence.

## Open-Source Leverage Plan

The existing 100-project research is useful when adopted as concrete capability, not inspiration alone:

- Three.js `Water.js` (MIT): evaluate planar reflection for Moon Lake with a lower-resolution reflection target and automatic disable on low-end devices.
- Recast Navigation: replace steering-only pet movement with a real NavMesh when terrain and authored obstacles stabilize.
- glTF-Transform and Meshopt: continue as the required post-export pipeline; external texture and size budgets are now enforced, while generated LODs remain future work.
- Colyseus/geckos patterns: retain replaceable snapshots, bounded queues and deltas; add server movement envelopes.
- Auth.js/Supabase/GitHub OAuth: implement identity as infrastructure rather than custom password handling.
- HF smoke-plume and particle studies: keep particle density bounded and test overdraw on real devices.
- three-vrm and glTF sample assets: use as contracts for humanoid retargeting, skinning and loader regression fixtures.

Direct source reuse must preserve the upstream license and ship tests for memory, latency and visual behavior.

## Delivery Estimate

Assuming 2-4 engineers plus part-time art/design:

| Milestone | Estimate |
|---|---|
| Invite-only staging with guest/OAuth identity | 2-4 weeks |
| Public beta with accounts, cloud saves, moderation basics and device evidence | 2-4 months |
| Commercial-quality vertical slice in one region | 6-9 months |
| Commercial launch with live operations and content cadence | 9-15+ months |

The project should aim to beat small commercial products through coherence, identity continuity, responsiveness and trustworthy operations, not by pretending procedural content already matches a hand-authored art pipeline.
