# Iteration Record: 2026-11-26

This pass focused on product trust, safety and visual performance rather than adding disconnected features.

## Delivered

### Save ownership and data control

- Added schema-versioned JSON export and validated import.
- Saves now include companion/care data, room, memories, first-session progress, quality preference, field notes, blocked names, guest nickname and petting permission.
- Imports sanitize bounds, species, colors, room items, memories and onboarding values.
- Local saves synchronize across open tabs and can be permanently deleted.
- Unknown save versions are rejected without overwriting current state.

### First-session goal path

- Home shows four persisted goals: feed, enter the meadow, discover a field note, and complete a social action.
- The guide survives reloads and disappears after all four goals complete.
- Keyboard emotes and normal social interactions both count as the social step.

### Guest identity

- Staff/admin/official aliases are rejected before entering the world.
- The server independently normalizes protected names to `Guest`, so bypassing the client does not preserve impersonation.
- Nickname whitespace, zero-width characters and control characters are sanitized.

### Server movement and abuse bounds

- Player speed, pet speed and teleport distance are bounded by the server.
- Zone-changing travel has an 8-second cooldown and a maximum distance.
- Impossible movement is clamped for observers and corrected on the source client.
- Chat and interaction events have server-side per-session cooldowns.
- Telemetry records movement clamps, accepted/rejected travel, chat limits and interaction limits.

### Quality modes

- Auto: adaptive resolution, PBR hero assets, Lambert environment, dynamic shadows.
- Detail: 1024 px shadows, higher minimum resolution, Bloom and Sharpening enabled.
- Performance: DPR cap 1.0, 512 px shadows, no Bloom/Sharpen, lower adaptive range.
- The setting persists in the save and is covered by browser tests.

### Visual detail

- Painted bench and shoreline rock selected assets upgraded to 2K PBR; street lamp remains 1K because it already has 30k triangles.
- Texture dimensions are parsed directly from embedded PNG/JPEG data by the validator.
- Added a 1024 px baked ground-contact AO/canopy-shadow layer generated from collision footprints.
- Generic environment materials retain albedo, normal, bump, alpha, emissive and fog while using Lambert lighting.
- Solid-color static props are packed into shared vertex-colored batches.

### Operations

- `/health` returns JSON readiness, release and limits.
- `/metrics` exposes Prometheus text metrics for clients, players, zones, telemetry, movement corrections and backpressure.
- Performance CI budgets now cover FPS, DPR, shadows, transparent meshes, foliage, environment meshes, materials and triangles.

### World expansion and object interaction

- Expanded the playable world from roughly 136 m to 168 m and increased the boundary from 68 to 84.
- Added Starfall Ridge and Cedar Pass with roads, signs, lamps, distinct landmarks, trees, flowers and seating.
- Added `Sit on ... (E)` and `Stand up` interactions for benches and outdoor chairs.
- Sitting selects the `Sit` animation, lowers first-person/third-person camera height, places the pet beside the seat, and stands automatically on movement.
- Registered interactive seats for procedural benches and the authored outdoor table/chair set.
- Increased broadleaf tree trunk height and canopy spread to move the procedural forest away from a shrub-like scale.
- Reworked Home-pet cleanup: pillow/cushion/base-pad nodes are removed recursively in World, ground aura and shadow were reduced so the Home bed does not appear to travel with the pet.

### Open-source trees and seating

- Added CC0 Poly Haven `Island Tree 02`, reduced during ingestion from roughly 1.76M source polygons to 57,151 runtime triangles.
- Added three decimated hero-tree placements and one or more authored Outdoor Table Chair Set placements.
- Added source URLs, author attribution, texture dimensions and per-role budgets to the external asset validator.

### Deployment topology

- Added multi-stage web and world-server Dockerfiles, `docker-compose.yml`, and Nginx WebSocket/reverse-proxy configuration.
- Production builds now default to same-origin `/world` WebSocket routing when no explicit server URL is configured.
- Added container deployment, TLS, health, scaling and in-memory-state caveats to `docs/CONTAINER-DEPLOYMENT.md`.

## Verification

- `npm run verify`
- `npm run smoke:world`
- `npm run smoke:character`
- `npm run smoke:resolution`
- `npm run smoke:performance`
- `npm run smoke:quality`
- `npm run smoke:save`
- `npm run smoke:onboarding`
- `npm run smoke:ws`
- `npm run smoke:movement`
- `npm run smoke:monitor`
- `npm run smoke:load` with `WORLD_LOAD_CLIENTS=64`

## Still Open

- OAuth/passkey identity and signed WebSocket tickets.
- Managed Postgres/cloud saves, backups and cross-device ownership.
- Full server collision simulation and client prediction/reconciliation.
- Server-side moderation queue with retained evidence.
- Mobile real-device thermal and 30-minute soak evidence.
- Authored character LODs, facial controls, cloth, fur and production animation.
