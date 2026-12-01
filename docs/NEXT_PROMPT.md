# Next Milestone Prompt — From Strong Course Slice to Production-Inspired Vertical Slice

You are taking over the `virtual-pet` repository.

## Current baseline

The project already has:

- Home care, feeding, sleeping, customization and local persistence;
- Home → World state continuity, including Fullness, Energy, Mood, sleeping, body size and 3D accessories;
- one lazy-loaded `/world` route with 27 zones and a roughly 168m playable meadow;
- 16 deterministic resident player/pet pairs;
- real Blender-generated skinned players and pets;
- a Node.js WebSocket world server with 64-client cap, 42m/area interest management, proximity-validated interactions, target locks, rate limits, static-collision authority, session takeover, reconnect backoff and metrics;
- signed-in reports with a moderator queue, appeals, mute/kick/ban enforcement and audit retention;
- A* navigation-grid routes, separation steering and raised bridge/dock/platform contact;
- refresh continuity for identity, safe position, zone, view, waypoint, selection and active challenge;
- a same-origin BroadcastChannel fallback;
- exploration Field Notes, data-driven 27-zone map, seat interactions, chat, weather, shared fetch, photo mode and procedural audio;
- static scene batching, distance culling, animation LOD, on-demand GLB loading and adaptive rendering;
- passing `verify`, `smoke:world`, `smoke:movement`, `smoke:moderation`, `smoke:session`, `smoke:movement-feel`, device emulation and a short soak harness check.

This is a production-inspired course vertical slice, **not** a commercial MMO.

## Objective

Create the next substantial milestone without adding more HUD buttons. Improve the product where a player would immediately notice the difference:

1. character and pet visual fidelity;
2. world art density and composition;
3. believable movement and collision;
4. authoritative-enough multiplayer architecture;
5. long-session stability and measurable performance.

## Hard scope

- Keep one public world model. Do not introduce user-facing rooms.
- Keep Home → World state continuity and the current packet/domain contracts.
- Keep BroadcastChannel only as a fallback; do not describe it as production networking.
- Do not break existing routes or smoke tests.
- Do not use unlicensed assets.
- Do not claim production readiness unless every acceptance criterion below is met.

## Priority 1 — Hero asset replacement

Replace generated low-poly placeholders for the most-seen assets first.

### Player and pet assets

- Hand-sculpt or properly retopologise at least:
  - one hero player body;
  - one hero pet family.
- Target:
  - 55–85 bones for the hero player;
  - facial shape keys for blink, smile, mouth and brow;
  - 3 mesh LODs;
  - authored UVs and PBR textures;
  - authored hair/clothing/accessory deformation;
  - pet ear, tail and scarf secondary motion.
- Preserve clip names used by runtime:
  - Idle, Walk, Run, Wave, Pet, Play, Sit, Sleep, Speak, PhotoPose.
- Keep procedural and existing GLB fallback compatible.

### Animation

- Replace linear/procedural walk cycle with a proper blend space:
  - speed, turn rate and acceleration;
  - foot planting and root motion policy;
  - IK for feet and furniture sitting;
  - paw contact for rest and play;
  - additive breathing and gaze.
- Add regression checks for clip presence, loop mode, root motion and LOD switching.

## Priority 2 — Hero-zone art pass

Upgrade four zones before expanding again:

1. **Welcome Plaza**
2. **Crystal Falls**
3. **Festival Green**
4. **Lavender Farm**

Requirements:

- authored modular kit instead of visible box assemblies;
- coherent path edges, retaining walls, stairs and handrails;
- better rock/cliff silhouettes at Crystal Falls;
- non-flat waterfall and pool treatment with foam and depth;
- greenhouse with proper mullions, planting beds and interior silhouettes;
- festival details with cloth, ribbons, baskets and believable props;
- three-layer foliage system: canopy, mid shrub and ground cover;
- no foreground tree or sign covering the initial camera.

Acceptance:

- screenshots at 1440×1000 from each zone;
- no obvious primitive seams at normal camera distance;
- no sign/nameplate obscuring the selected subject;
- visually distinct palette and skyline per zone.

## Priority 3 — Navigation and collision

- Replace the current 1.5 m A* grid with authored polygon NavMesh data for slopes, stairs and furniture-aware routes.
- Add:
  - walkable polygons;
  - obstacle carve-outs;
  - recovery when an agent is off-mesh;
  - crowd separation;
  - pet teleport only when far behind or stuck.
- Add deterministic collision regression tests for:
  - fountain;
  - stage;
  - lake/pool edges;
  - benches and fences;
  - Crystal Falls cliffs;
  - Lavender Farm rows.

## Priority 4 — Network authority

Static movement and collision authority are implemented. The next network-authority increment is:

- replayable movement commands and dynamic actor collision;
- authoritative animation/hit validation;
- activity participation tokens;
- weather/activity versioning;
- resumable session tokens bound to account identity.

Extend the existing interest index:

- benchmark cross-zone radius queries at larger populations;
- add cross-process/sharded query coordination when measured demand requires it;
- per-client bandwidth budget;
- delta-compressed transforms;
- priority for nearby/visible/selected entities.

Targets:

- 64 clients and 64 pets on one process;
- p95 presence fan-out under 5ms on the test machine;
- no stale remote entity after 2 seconds;
- reconnect within 5 seconds;
- automated 30-minute soak test.

## Priority 5 — Persistence and social trust

Implement a small backend store for:

- stable player ID;
- pet appearance;
- Field Notes;
- reports and blocks;
- session resume token.

Do not build a full account system unless the course schedule allows it. A signed local profile plus server-side session mapping is acceptable for this milestone.

## Priority 6 — Performance budget

Define and enforce:

- target 45–60 FPS at 1440×1000 on the demo machine;
- draw calls ≤ 350 for the hero-view frame;
- static batching kept;
- GLB loaded only within 24m;
- animation update rate LOD;
- texture memory budget;
- shadow map budget;
- no more than 120 simultaneous transient sprites.

Extend the debug console with:

- draw calls;
- triangles;
- texture memory estimate;
- JS heap if available;
- remote entity count;
- interest-cell count;
- bandwidth estimate.

## Required engineering

- Preserve `npm run lint`, `npm run build`, `npm run validate:assets`, `npm run smoke:world`, `npm run smoke:ws` and `npm run smoke:load`.
- Retain three full 30-minute soak runs.
- Add reconnect/resume test.
- Update asset manifest with LOD paths, sockets, shape keys, UV sets and texture budgets.
- Keep docs honest about what remains non-production.
- Make one clean Chinese Git commit and report the commit hash.

## Acceptance bar

Not complete unless:

1. One hero player and one hero pet use hand-authored production-style meshes.
2. Hero player has facial shape keys and 3 LODs.
3. Four hero zones have a visible authored-art pass.
4. Initial camera composition has no foreground sign/tree obstruction.
5. Pet navigation uses a real navigation graph or NavMesh.
6. Server owns movement validation and spatial interest indexing.
7. 64-client load and 10-minute soak tests pass.
8. Reconnect restores the same session within 5 seconds.
9. Existing Home → World continuity still works.
10. README/docs clearly separate implemented features from future production work.

## Final report

Return:

- commit hash;
- before/after screenshots;
- performance numbers;
- asset triangle/texture budgets;
- test outputs;
- updated requirement counts;
- an honest statement of whether the result is now a true production-quality vertical slice or still a strong course prototype.
