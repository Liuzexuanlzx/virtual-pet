# Shared World Architecture

## Scope

Virtual Pet has two explicit spaces:

| Space | Responsibility |
|---|---|
| Home | Private care, feeding, sleep, appearance, room decoration, local saves, and memories |
| Sunny Meadow | Shared multiplayer presence, exploration, social interaction, map, weather, and shared activities |

Users see one logical public world. There are no room creation, room codes, or host concepts. The current server supports 64 clients. Transparent sharding is future work.

## Runtime Layers

```text
React pages
  ├─ Care / Customize / Memories
  │    └─ AppState + localStorage
  └─ World.tsx  (lazy-loaded)
       ├─ WorldCanvas.tsx
       │    └─ WorldScene (Three.js)
       │         ├─ first-person input, pointer lock, optional third person
       │         ├─ local/remote players and pets
       │         ├─ distance-based animation LOD + procedural fallback
       │         ├─ zones, environment, weather, and effects
       │         └─ selection, interactions, and snapshots
       ├─ WorldMap.tsx
       │    ├─ data-driven 27-zone map
       │    ├─ live player/pet markers
       │    └─ waypoint, Field Notes, and demo travel
       ├─ useWorldDiscovery.ts
       │    └─ localStorage exploration progress
       ├─ MeadowTrailCard + meadowTrail.ts
       │    └─ authored three-step objective + persisted reward state
       ├─ worldAudio.ts
       │    └─ procedural ambience after a user gesture
       └─ useWorldPresence.ts
            ├─ WebSocket primary transport
            ├─ BroadcastChannel fallback
            ├─ exponential reconnect with jitter
            ├─ full presence / compact presence delta / recovery request
            └─ chat / interaction / weather / activity / meta
server/
  ├─ world-server.mjs
       ├─ presence normalization
       ├─ generated static-collision manifest + server resolution
       ├─ moderation sanction enforcement
       ├─ zone set + 42 m radius-bucket interest index
       ├─ distance checks and interaction target locks
       ├─ chat and packet limits
       ├─ heartbeat and stale-session cleanup
       ├─ slow-client backpressure protection
       └─ /health and /metrics
  ├─ auth-service.mjs
       ├─ account sessions and cloud saves
       ├─ report queue / appeals / moderation actions
       └─ WebSocket tickets
  ├─ auth-store.mjs
       ├─ file/Postgres persistence
       └─ moderation reports, sanctions and audit retention
  └─ world-collision-map.json
       ├─ 549 static colliders
       ├─ 27 zones
       └─ bridge / dock / platform walking surfaces
```

## Main Data Flow

1. `World.tsx` restores a stable guest session ID from `virtual-pet-world-session-v1` or binds the presence to the signed-in account ID.
2. `derivePetWellbeing()` converts Home fullness, energy, sleep state, and personality traits into world capabilities.
3. `WorldScene` creates the local player and animated pet. First-person view, world body, and pet follow state share the same runtime entity.
4. `WorldScene` emits a `WorldSnapshot` about every 220 ms for HUD, map, and Nearby updates.
5. The page constructs `PeerPresence`; `useWorldPresence` reports it every 300 ms when visible and every 1 s when hidden. Refresh continuity restores safe position, zone, view, waypoint, selection and active challenge before the next report.
6. WebSocket is used when available; otherwise the page falls back to same-origin `BroadcastChannel`.
7. The server filters presence by same zone or a 42 m radius.
8. `syncRemotePeers()` creates or updates remote players and pets from accepted presence.
9. Remote player and pet targets are interpolated between accepted presence snapshots instead of jumping to each packet.
10. Chat, interactions, weather, and activity use separate packets. Population and active-zone counts use `world-meta`.
11. Player actions travel through presence so nearby clients can play matching player and pet clips. The server resolves incoming player/pet positions against the generated static-collision manifest and returns a reasoned correction when speed, zone or overlap is invalid.
12. The Meadow Trail state machine consumes zone, seat, and landmark snapshots, then writes progress to `virtual-pet-meadow-trail-v1` and the existing cloud-save `world` payload.

The server binds `player.id` and `pet.id` to the presenting session and rejects a second live socket that claims an already-connected session. These are integrity checks, not authenticated accounts; OAuth/passkey tickets remain required before public launch.

## Home → World State Contract

`src/world/petWellbeing.ts` is the single derivation layer shared by Home and World.

```text
Home AppState
  ├─ fullness ─────────────┐
  ├─ energy ───────────────┤
  ├─ sleeping ─────────────┼─→ PetWellbeing
  └─ custom.traits ────────┘     ├─ mood
                                 ├─ canPlay / canFetch
                                 ├─ speedMultiplier
                                 ├─ followDistance
                                 ├─ wanderRadius
                                 └─ readiness
```

Visible effects:

- hunger or low energy blocks World Play/Fetch;
- low energy reduces movement speed;
- sleeping drives the Sleep clip;
- petting a sleeping pet wakes it;
- World Play/Fetch consume energy;
- independence and curiosity change follow and wander behavior;
- body size changes 3D scale;
- accessories and per-part tinting are applied to the real skinned model;
- first-person mode hides the local full-body avatar while remote clients still see it.

## Transport Strategy

WebSocket is the primary demo transport:

- works across isolated browser contexts;
- allows server validation and rate limiting;
- exposes connection, player, zone, and packet telemetry;
- enforces a clear capacity limit and full-server response.

`BroadcastChannel` remains a course-demo fallback:

- used when `VITE_WORLD_SERVER_URL` is absent or WebSocket is unavailable;
- convenient for a one-command `npm run dev` demo;
- cannot provide server validation and must not be presented as production multiplayer.

## Interest Management

The server does not broadcast every position to every client.

```text
recipient receives source presence when:
  same player zone
  OR 2D player distance <= 42 m
```

Each client tracks observed sessions. When two clients leave interest range, both receive `leave`, preventing stale entities from remaining forever.

### Presence snapshot and delta protocol

The first presence packet for an observed session carries the complete peer contract: player identity and appearance, pet customization and wellbeing, transform, action, and weather. Later packets use `presence-delta`, which carries only mutable transform and action fields.

```text
first observation -> presence (full state)
later updates     -> presence-delta (mutable state)
missing base      -> presence-request -> presence (full recovery)
leave interest    -> leave
```

The client ignores packets older than the cached `sentAt`. If a delta arrives before the full snapshot, it asks the server for the full presence instead of rendering a partial peer. The server tracks which sessions each socket has observed and emits full state again after an interest re-entry or recovery request.

This reduces steady-state bandwidth without weakening late-join or reconnect correctness. Packet-drop and slow-client metrics include full snapshots, deltas, queue drops, and closed slow clients.

`world-meta` is independent of near-field presence:

- `totalPlayers`: total logical population;
- `activeZones`: number of zones with at least one player;
- `serverTime`: server clock.

## Current Server Limits

- Zone and radius-bucket candidate indexes avoid unconditional full-population scans; same-zone fan-out remains linear because every peer in that zone is interested.
- One Node process and one logical world.
- No transparent sharding, cross-process handoff, or database.
- Movement prediction is client-side; the server resolves speed, known-zone travel, static collisions, dynamic actor separation and vertical jump envelopes against generated world data, then returns corrections.
- Moving-prop physics and replayable movement-command simulation remain future work.

## Server Responsibilities

The server currently handles:

- speed envelopes, legal teleports, known zones and static-collision resolution;
- moderation sanction refresh, chat mute, kick and ban enforcement;
- report queue, appeal metadata and moderator action audit;
- packet size and frequency limits;
- session, name, color, position, and action normalization;
- interaction proximity checks;
- target locks for concurrent pet interactions;
- disconnect handling, heartbeat, and stale presence cleanup;
- nearby chat filtering;
- shared weather and fetch activity state;
- slow-client backpressure and stale packet dropping;
- `/health` and `/metrics` snapshots, including byte, full-presence, delta, queue-drop, and slow-client telemetry.

The server does not yet handle:

- full dynamic-body physics or remote-player animation validation;
- replay tokens or authoritative hit validation;
- cross-process sanction delivery;
- transactional inventory or activity rewards.

## World Data Contract

`src/world/worldData.ts` owns:

- 27 `WorldZone` definitions;
- 27 POIs;
- 16 deterministic resident definitions and patrol points;
- packet and presence contracts;
- map snapshots and selected-entity contracts;
- pure helpers such as `worldToMap()`, `zoneAt()`, and `distance2D()`.

Adding a zone updates the map, travel points, POI icons, and Field Notes from the same coordinate source.

## Meadow Trail State

`src/world/meadowTrail.ts` owns the one authored gameplay loop:

1. enter Wildflower Rise;
2. sit once in the Great Oak seating ring;
3. return within landmark range of the Welcome Plaza map board.

The versioned state stores step, run number, timestamps, and the completion memory id. It follows the existing guest persistence pattern and is normalized by `server/auth-service.mjs` inside the cloud-save `world` object. Completion adds a durable memory to `AppState`; replay resets only the trail progress, not the memory.

## Asset Runtime

`src/three/worldAssets.ts` loads seven Blender-generated assets:

- three player variants with 45 bones and 14 clips each;
- four optional world-pet bodies with 43 bones and 12 clips each.

Default pet rendering uses `src/three/pet.ts` with the exact same 10 species models, dye zones, and accessory rigs as Home. `tickWorldPetRig()` adds walk, run, play, pet, dance, cheer, trick, sleep, speak, gaze, and micro-action layers without substituting a different creature model.

Runtime behavior:

- `SkeletonUtils.clone` clones skinned hierarchies;
- each instance receives independent material tints;
- `AnimationMixer` crossfades clips;
- procedural layers add gaze, blinking, speech, breathing, gait accents, and pet micro-actions;
- the fallback avatar is always hidden after the GLB is active;
- accessories follow real head-bone world positions.

## Static Batching

`worldBuilders.ts` merges opaque static meshes with matching batch signatures after the environment is generated.

Batch keys include:

- material identity and core properties;
- indexed/non-indexed geometry;
- vertex attribute layout;
- shadow flags.

Clouds, butterflies, POI rings, dynamic props, and the shared ball remain separate.

## Rendering Budgets

- Local movement accelerates and decelerates smoothly while retaining bounded collision substeps.
- Jumping uses Coyote Time, a 150 ms input buffer, variable hold height, a bounded gravity arc, grounded landing state, replicated action/height, and raised platform surfaces.
- A 1.5 m navigation grid supplies A* routes; residents and exploring pets use path following plus dynamic separation and collision-aware replanning.
- Remote players and pets interpolate between accepted snapshots instead of jumping to packet positions.
- Soft particle and heart textures are cached; short-lived sprite materials remain independently disposable.
- The shadow camera follows the local player and covers the near field only.
- Static geometry is batched by material and topology.
- The renderer starts from the device pixel ratio, capped at 1.5×, and adapts down to 0.58× under sustained frame pressure.
- Dynamic resolution steps down when smoothed FPS is low and recovers when FPS has headroom.
- Bloom is disabled in reduced mode or when resolution scaling falls below the quality threshold.
- Shadow maps use 1024 px by default and 512 px on the lowest tier. Static shadows refresh at about 3 Hz, while characters use soft blob shadows.
- Near characters use full animation updates; distant characters update less often or stop costly updates.
- Visual regression captures use a fixed camera and fixed animation sample.

## Testing Strategy

- `check:data` validates world IDs, bounds, POIs, resident routes, map projections, weather labels, and chat payload limits.
- `validate:assets` reads each GLB binary chunk and verifies skin accessors, weight sums, joint indices, clips, materials, and triangle budgets.
- `smoke:world` covers Home-to-World state propagation and the core social loop.
- `smoke:movement` validates speed clamping, static/dynamic collision correction, vertical jump envelopes, reserved-name protection and legal zone travel.
- `smoke:movement-feel` validates Coyote Time, input buffering, variable jump height and raised-surface contact.
- `smoke:session` validates refresh restoration, seated-state restoration and offline/online reconnect continuity.
- `smoke:loading` forces WebGL startup failure and verifies retry recovery.
- `smoke:moderation` validates report queueing, mute, appeal, ban, revoke and report resolution.
- `acceptance:devices` checks iPhone/Android emulation and verified operator evidence.
- `soak` samples FPS, memory and reconnect recovery for 30 minutes by default.
- `smoke:trail` completes the authored Meadow Trail through the live UI and verifies persistence, reward memory, reload, and replay.
- `smoke:character` checks isolated player and pet silhouettes across representative poses.
- `smoke:resolution` validates adaptive-resolution behavior.
- `smoke:ws` proves WebSocket transport and samples remote positions to reject packet-sized visual jumps.
- `smoke:load` runs configurable synthetic populations across three interest groups and asserts population convergence, neighbor counts, indexed candidate reduction, delta delivery, and backpressure safety. The production envelope has passed at 24, 48, and 64 clients; an isolated run also passed at 192 clients.

## Future Architecture Work

- full server dynamic-body physics and replayable movement commands;
- cross-process or sharded interest management;
- binary or quantized delta encoding and priority scheduling;
- transparent sharding and cross-process handoff;
- managed identity, database, moderation staffing and operational tooling;
- terrain-aware NavMesh polygons, slope IK and full foot contact;
- production LOD imprints or impostors for distant characters and foliage.
