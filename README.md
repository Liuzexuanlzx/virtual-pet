# Virtual Pet

A 3D virtual-pet course project built around a **private Home care loop → shared Sunny Meadow world** journey. The stack is React, TypeScript, Three.js, Vite, and a Node.js WebSocket server.

The goal is not to imitate a commercial MMO. It is to complete the product chain that course prototypes often omit: pet appearance and care state carry into the world, multiple players and pets coexist, interactions are validated by a server, exploration creates persistent feedback, and 3D rendering has explicit budgets.

> Positioning: **production-inspired course vertical slice with an invite-only account foundation**. The project includes email/GitHub identity, versioned cloud saves, short-lived WebSocket tickets, bucketed interest management, server-side speed/static-collision resolution, an operator moderation queue, refresh/reconnect continuity, and 24/48/64-client protocol tests plus a 192-client isolated stress run. It still lacks full dynamic-body server physics, transparent sharding, managed-database failover evidence and real-device thermal proof, so it must not be described as a commercial MMO.

![Virtual Pet Home](docs/screenshots/home-v5.png)

![Virtual Pet Home Studio](docs/home-qa/reference/studio-room.jpg)

![Virtual Pet entry screen](docs/screenshots/entry-v5.png)

![Virtual Pet shared world](docs/screenshots/world-v7.jpg)

![Jacaranda Station](docs/screenshots/jacaranda-station-v1.jpg)

![Spring Art Studio](docs/screenshots/spring-art-studio-v1.jpg)

![Autumn Maple Island](docs/screenshots/autumn-maple-island-v1.jpg)

![Winter Hot Spring](docs/screenshots/winter-hot-spring-v1.jpg)

![Sakura Waterside Room](docs/screenshots/sakura-waterside-room-v1.jpg)

## Play The Prototype

There is no hosted player URL yet. To run the current build locally:

```bash
npm ci
npm run dev:world
```

Open `http://127.0.0.1:3000/`, care for the pet in My room, then open Shared meadow. Guest play remains available without an account. In Settings, a local-development magic link or configured GitHub OAuth can upgrade the guest save into a versioned cloud save. Virtual Pet never creates or stores a password: email ownership or GitHub's verified email proves account ownership.

The same browser build runs on Windows, macOS, Android and iPhone. Use `npm run dev:world:lan` for phone testing over Wi-Fi, or `npm run smoke:mobile` for the 390x844 touch and layout check. See [Windows, macOS and Mobile Support](docs/CROSS-PLATFORM.md) for requirements, safe-area behavior and firewall guidance.

### The main journey

The product is organized around one continuous loop rather than a collection of disconnected demos:

```text
Care at Home → Explore Sunny Meadow → Discover a field note → Share a moment → Keep it in Memories → Personalize the return
```

Home shows the next step and the current progress. Sunny Meadow carries the same pet, care state, outfit and field notes into the world. Memories turns those visits into a visible story, while Customize makes the same companion feel personal wherever it appears. See [MAIN-JOURNEY.md](docs/MAIN-JOURNEY.md) for the stage contract and acceptance checks.

The shared room, companion previews and world scenes follow one art direction documented in [VISUAL-LANGUAGE.md](docs/VISUAL-LANGUAGE.md). Meadow Cream is the signature palette; alternate palettes remain available in Settings without changing the product hierarchy.

Water uses the stylized multi-layer surface documented in [WATER-SYSTEM.md](docs/WATER-SYSTEM.md), keeping Fresnel, animated roughness, foam and ripple detail inside the existing 60 FPS hardware profile.

Visible actor geometry and collision footprints now share one contract, and focal oak trees use authored LOD assets. See [COLLISION-AND-LOD.md](docs/COLLISION-AND-LOD.md).

Local mode returns the development sign-in link directly in the browser. Production requires `RESEND_API_KEY` and `AUTH_EMAIL_FROM` for email or GitHub OAuth credentials. See [Accounts And Cloud Saves](docs/ACCOUNTS-AND-CLOUD-SAVES.md) and [Identity And Password Management](docs/PM-CRITICAL-AUDIT-50.md#identity-and-password-management).

## Core Experience

### 1. The same pet exists in Home and the World

- All 10 Home species rebuild in the shared world from the same model, dye zones, proportions, and accessory placement used by the Home viewport.
- Home-only pillow/base meshes are excluded from World and the remaining body is re-grounded on the terrain.
- Species, colors, per-part tinting, accessories, accessory colors, and size carry into the 3D world.
- Fullness, energy, mood, and sleeping state affect the world pet in real time:
  - an overly hungry or tired pet cannot start active play or fetch;
  - energy changes movement speed;
  - sleeping uses the Sleep clip and petting can wake the pet;
  - independence and curiosity change follow distance and wandering range.
- World play and fetch consume Home energy and write back to shared local state.
- Accessories are real 3D meshes attached to the skinned character's head socket, not painted textures.

### 2. First-person exploration with a companion

- The world starts at player eye height in first-person mode rather than an overhead third-person view.
- Click the 3D world to capture the pointer, move the mouse to look, press `Esc` to release, and press `V` to toggle third person.
- First-person presentation includes arms, cuffs, hands, walking sway, running FOV, and head bob.
- The pet follows in front and to the right of the player, with Follow, Recall, Sleep, Play, and Trick states.
- Players can use Wave, Cheer, Dance, Point, and Throw. Pets can use Dance, Beg, Spin, and related actions.
- The action bar exposes `Wave / Cheer / Dance / Point / Throw / Pet trick` with shortcuts `1–6`; remote actions synchronize through presence.
- Third-person camera collision shortens the boom when trees, benches, lamps, or large props would block the view.
- Local movement uses acceleration/deceleration, bounded collision substeps, and frame-rate-independent turning.
- `Space` and the mobile Jump button use Coyote Time, a 150 ms input buffer, variable hold height, raised bridge/dock/platform contact, replicated height/action, shadow feedback and low-obstacle clearance.
- A navigation grid supplies long-distance A* routes, dynamic separation and collision-aware replanning for residents and exploring pets.

### 3. One persistent shared world

- **27 zones across roughly 168 m**, including Starfall Ridge, Cedar Pass, Jacaranda Station and all four seasonal Pittura scenes, with no user-visible room list or room code.
- **16 groups of deterministic residents** patrol from a shared clock, so tabs do not generate different worlds.
- Regional content includes Festival Green, Lavender Farm, Sunrise Terrace, and Crystal Falls.
- WebSocket is the primary multiplayer transport. Same-origin BroadcastChannel remains a browser-only fallback.
- The server supports up to 64 players in production configuration and uses **42 m distance + same-zone** interest management backed by zone and spatial-bucket candidate indexes.
- Configurable 24/48/64-client tests verify shared population, indexed interest lookup, delta traffic, and a nearest-20 visual-neighbor cap under dense groups.
- Nearby peers receive one full presence snapshot, then compact transform/action deltas. A client that observes a delta before the snapshot requests full-state recovery.

### 4. Exploration is more than a static map

- Entering a new zone writes a local Field Note and shows a one-time discovery message.
- The full-screen map and Home card show `discovered / 20` progress and the next undiscovered zone.
- Map, POIs, roads, player arrows, pet markers, and undiscovered-zone state share one world-coordinate data source.
- Waypoints, distance hints, 3D destination rings, and demo fast travel support presentations.

### 5. Social interaction

- Nearby list, click-to-select 3D entities, distance validation, and permission checks.
- Pet, Play, and Wave interactions; remote pets can be petted by other players.
- The server validates distance and uses per-target locks to prevent concurrent interaction conflicts.
- Nearby and World chat channels with server rate/length limits and local blocking.
- 3D speech bubbles, speaking animation, quick phrases, player hiding, and local report records.
- Pet permission states, help panel, 4K photo capture, and a shared fetch mini-game.

### 6. Characters and animation

- Three Blender-generated skinned player variants: 45 bones, 14 clips, and about 34k triangles each.
- Four optional Blender-generated world-pet rigs remain available for future skeletal locomotion research, but the player-facing world now uses the same 10 Home species models for identity continuity.
- AnimationMixer crossfades Idle, Walk, Run, Wave, Pet, Play, Sit, Sleep, Speak, PhotoPose, and related states.
- Procedural layers add breathing, weight shifts, shoulder/hip counter-rotation, forearm and wrist motion, and asymmetric idle poses.
- Pets occasionally sniff, tilt their head, shake, or flick an ear while following or idling, with short speed adjustments.
- Head gaze, blinking, speaking jaw motion, emotional aura, footstep particles, soft shadows, and 3D accessories.
- GLB assets load near the player; lightweight fallbacks remain available at distance and during loading.

### 7. Scene and rendering engineering

- Procedural sky, clouds, fog, grass, flowers, butterflies, rain, fireflies, lamps, and golden-hour lighting.
- Bounded weather-aware wind gusts add fluttering leaves without unbounded particle allocation.
- Ponds and lakes add animated roughness, moving bump detail, shore foam and expanding ripple rings.
- Ten species use separate movement profiles: trot, hop, waddle, prowl, hover, wriggle and scurry.
- World rendering keeps adaptive real-time resolution while the photo action renders a true 3840x2160 PNG.
- Crystal Falls uses a dynamic water-ribbon shader, foam, looping mist, and layered rock forms.
- Selected CC0 Poly Haven hero props add authored PBR detail to two plaza/rest benches, five fountain-area lamps, and six pond/lake bank rocks. Benches and rocks use 2K texture sets; the 30k-triangle lamp remains at 1K.
- Three hero trees use a decimated CC0 Poly Haven `Island Tree 02` model (1.76M source polygons reduced to about 57k), and one authored outdoor table/chair set adds usable seating without replacing the identity characters.
- Static environment surfaces keep their albedo, normal and bump texture detail but use cheaper Lambert lighting; solid-color props are packed into shared vertex-color batches. Characters and external hero assets keep PBR response.
- Deterministic residents, perched birds, and small environmental props add life without desynchronizing clients.
- Static meshes batch by material, reducing draw calls for trees, rocks, fences, and decorations.
- Adaptive render resolution raises the high-DPI ceiling when possible and quickly lowers render cost when FPS falls.
- Background tabs pause world updates and composer rendering instead of competing with the foreground world for CPU, GPU memory, or WebGL command time.
- Static shadows refresh at about 3 Hz, characters use soft blob shadows, and the nearest six players plus ten pets receive full detail while distant actors retain presence and map state.
- Multiplayer visibility is capped at the nearest 20 sessions on both the server and client, with farthest-neighbor eviction instead of accepting unbounded scene growth.
- Shadow-map size also follows the quality tier so input and animation updates do not wait for expensive rendering.
- The third-person camera uses collider sweeps and stabilizes frame-rate-dependent interpolation.

### 8. Accounts, cloud saves, onboarding and quality choices

- Home opens with a persisted four-step first-session path: feed, enter, discover and socialize.
- Settings supports email magic links and optional GitHub OAuth, versioned cloud saves, cross-device restore, conflict detection, account export and account deletion.
- The server uses HttpOnly SameSite cookies, CSRF checks, hashed one-time tokens, rate limits, and short-lived signed WebSocket tickets; no password is stored.
- Settings exports a schema-versioned save, validates imports, synchronizes open tabs and permanently deletes local data.
- World data is included in the save: field notes, Meadow Trail progress, blocked players, guest nickname and petting permission.
- Protected staff/admin nicknames are rejected and normalized again on the server.
- Signed-in reports enter a moderator-only queue with evidence, appeals, mute/kick/ban actions, sanction history and revocation; the world server enforces mutes and bans.
- Refresh restores the same identity, safe position, zone, view, waypoint, selection and active challenge; normal network loss reconnects without losing the session.
- Users can choose Auto, Detail or Performance quality; the choice persists and controls DPR, shadows, Bloom and Sharpening.
- `/health` serves JSON readiness/configuration and `/metrics` serves Prometheus text metrics.

### 9. Seats, taller trees and the expanded meadow

- Benches and authored outdoor chairs expose contextual `Sit` / `Stand up` actions with the `E` shortcut.
- Seated players use the Blender `Sit` clip, a lower camera, and a pet waiting position beside the seat; movement stands the player automatically.
- World size increased from roughly 136 m to 168 m with Starfall Ridge and Cedar Pass, extending paths, lighting, flowers, colliders and POIs.
- Broadleaf trees are taller and wider, while three hero trees use a decimated CC0 Poly Haven scan and outdoor furniture uses a CC0 authored table/chair set.
- Home-only pillow/base nodes are removed recursively in World and the pet ground aura/shadow is contact-sized rather than a portable mat.

### 10. Meadow Trail authored objective loop

- A three-stop course-demo objective starts in the World HUD: visit Wildflower Rise, sit once beneath Great Oak, then return to the Welcome Plaza map board.
- The card shows explicit step progress and can mark the next landmark as a waypoint. Demo travel and normal walking both count.
- Progress persists under `virtual-pet-meadow-trail-v1` and is included in local saves, exported saves, and the existing cloud-save `world` payload.
- Completion plays shared celebration feedback, writes a visible `Meadow Trail completed` memory, and offers both **Read memory** and **Walk it again** actions.
- Replaying a run increments the run number without deleting completed memories; guest and signed-in saves use the same state machine.

## Controls

| Action | Input |
|---|---|
| Move | `WASD` or arrow keys, relative to first-person view |
| Run | `Shift` |
| Jump | `Space`, or the mobile Jump button |
| Look | Click the canvas and move the mouse, or drag |
| Release pointer | `Esc` |
| Toggle first/third person | `V` or the view button |
| Sit / stand near a seat | `E` or the contextual seat button |
| Player/pet actions | Action buttons or `1–6` |
| Third-person zoom | Mouse wheel |
| Select player/pet | Click a model or use Nearby |
| Map | `M` or Map |
| Chat | `C` or Chat |
| Close overlay | `Esc` |
| Mobile movement | On-screen direction controls and Jump button |
| World sound | Volume control in the header |

## Verification

Browser smokes require the local app and world server (`npm run dev:world`) unless they explicitly start their own temporary server.

```bash
npm run smoke:moderation
npm run smoke:session
npm run smoke:loading
npm run smoke:movement-feel
npm run acceptance:devices
SOAK_MINUTES=0.25 npm run soak   # harness check; release gate is the 30-minute default

npm run check:english
npm run lint
npm run check:data
npm run build
npm run check:runtime
npm run validate:assets
npm run check:payload
npm run smoke:world
npm run smoke:character
npm run smoke:resolution
npm run smoke:performance
npm run smoke:save
npm run smoke:auth
npm run smoke:account
npm run smoke:onboarding
npm run smoke:trail
npm run smoke:quality
npm run smoke:mouths
npm run smoke:ui-nav
npm run smoke:home-controls
npm run smoke:safety
npm run smoke:renderer
npm run smoke:accessibility
npm run smoke:ws-policy
npm run smoke:audio
npm run smoke:ws
npm run smoke:movement
npm run smoke:monitor
npm run smoke:load
```

- `check:english`: rejects CJK text in tracked source, documentation, UI strings, and repository-facing configuration.
- `check:data`: validates zone, POI, resident, route, map, weather, and chat contracts.
- `check:pet-time`: validates seven-day offline fullness decay, sleeping energy recovery, visit-day milestones, and old-save defaults.
- `check:runtime`: rejects external runtime CDN URLs and verifies local Scene Lab vendor assets.
- `validate:assets`: validates character GLB structure, skins, clips, weights and joints; it also enforces CC0 provenance, embedded 1K/2K textures, Meshopt compression, triangle limits and per-role file-size budgets for external props.
- `check:payload`: enforces public/model, public and production dist size budgets so asset growth cannot silently increase user download cost.
- `npm run verify`: runs the English-only check, lint, production build, local-runtime check, asset validation and WebSocket policy test in one command.
- `smoke:world`: verifies Home feeding, state carry-over, external prop loading, tree-canopy continuity, close-camera occlusion, rain textures, locomotion, jump/landing, speech, dual-browser chat, weather, shared activity, true 4K capture, 549-segment compound-collider sweeps, sustained static/dynamic clearance, NPC waypoint safety and gait synchronization.
- `smoke:movement`: verifies speed clamping, static/dynamic collision correction, vertical jump envelopes, reserved-name protection, interaction/chat cooldowns and legal zone travel.
- `smoke:movement-feel`: verifies variable jump height, input buffering, raised-surface contact and Coyote Time.
- `smoke:loading`: forces a WebGL startup failure, verifies the persistent error surface, then retries successfully.
- `smoke:moderation`: starts its own temporary server and verifies moderator-only queue access, mute, appeal, ban, revoke and resolution.
- `smoke:session`: verifies safe-position/view/zone/seat/challenge restoration after refresh and reconnect after network loss.
- `acceptance:devices`: verifies iPhone/Android emulation and can validate an operator real-device evidence file without treating emulation as a device pass.
- `soak`: samples FPS, frame time, heap, transport and forced reconnects for 30 minutes by default.
- `smoke:character`: renders fixed camera captures for player idle/walk/wave/sit and pet idle/walk/play, then runs silhouette regression.
- `smoke:resolution`: verifies the high-DPI ceiling and low-FPS adaptive-resolution path.
- `smoke:performance`: checks production-preview frame percentiles, pixel ratio, shadow budget, foliage density, transparency count and actor detail budgets.
- `smoke:save`: tests versioned save export, strict import, corrupt-version rejection and permanent local deletion.
- `smoke:auth`: starts a temporary authenticated world server and checks magic links, CSRF, account sessions, cloud-save revisions, conflict rejection, export, logout, and authenticated WebSocket tickets.
- `smoke:account`: drives the real Settings UI through sign-in, cloud sync, sign-out, restore, and account deletion.
- `smoke:onboarding`: completes the persisted feed, enter-world, discovery and social first-session path.
- `smoke:trail`: completes the three-stop Meadow Trail through the live World UI, checks the reward memory, reload persistence, memory page, and replay reset path.
- `smoke:quality`: verifies Auto, Detail and Performance budgets for DPR, shadows and post-processing.
- `smoke:renderer`: verifies Home, Customize and World entry never mount more than one visible WebGL viewport.
- `smoke:accessibility`: verifies map focus trapping/restoration and the chat live region.
- `smoke:ws-policy`: verifies terminal socket close codes do not enter an infinite reconnect loop.
- `smoke:mobile`: verifies a 390x844 phone viewport, safe bottom controls, touch targets, the compact tools menu, mobile rendering budgets, movement input and a complete jump/landing arc.
- `smoke:scenes`: verifies the seven Scene Lab cards, every standalone scene URL, full-screen routing and the return path.
- `smoke:mouths`: opens `/model-lab`, verifies all ten mouth selectors, keeps one WebGL viewport, switches to Bitsy and confirms the runtime GLB loads.
- `smoke:ui-nav`: verifies skip navigation, route titles and announcements, mobile Help access, progressive onboarding, the shortcut guide, 56 px navigation targets and non-drag accessory/room positioning.
- `smoke:home-controls`: exercises species, color, per-part gradient, accessory positioning, validation focus, save/undo, diary persistence, blocked-player management and comfort preferences.
- `smoke:safety`: verifies that blocking a resident hides them on the first world entry and that Settings unblock restores visibility.
- `smoke:room-theme`: verifies the local Desktop Studio Home theme, persisted wall/floor finishes, camera bounds, fallback visibility and fixed-camera visual regression.
- `smoke:station`: verifies Jacaranda Station map travel, zone transition, colliders, POI count and two-client WebSocket presence.
- `smoke:spring`: verifies Spring Art Studio travel, tower/easel/flower contracts, water detail, seating, collider count and WebSocket transport.
- `smoke:autumn`: verifies Autumn Maple Island travel, twin pavilions, maple/leaf count, lake collision, seating, water detail and WebSocket transport.
- `smoke:winter`: verifies Winter Hot Spring travel, courtyard structures, lanterns, snow drift count, steam/snow particles, seating and WebSocket transport.
- `smoke:sakura`: verifies Sakura Waterside Room travel, tea room/bridge/stream contracts, sculpted blossom instances, ground/falling petals, seating and WebSocket transport.
- `smoke:audio`: verifies the weather/rain mix, water proximity, movement cadence, interaction cues and mute path through the live World UI.
- `smoke:ws`: verifies full presence plus compact deltas, smooth remote interpolation, chat, and synchronized actions across isolated browser contexts.
- `smoke:movement`: verifies speed-hack clamping, authoritative client correction, legal zone travel, and reserved guest-name neutralization.
- `smoke:monitor`: verifies JSON health output and Prometheus text metrics.
- `smoke:load`: verifies synthetic clients in three distant interest groups and checks total population, near-field visibility, indexed candidate reduction, delta traffic, and backpressure telemetry. Set `WORLD_LOAD_CLIENTS` to exercise larger isolated envelopes; the committed safety cap remains 64.

Test evidence uses the operating system temporary directory, so the same scripts run on Windows, macOS and Linux.

## Project Structure

```text
src/
  App.tsx                       App shell, routes, auth/provider wiring
  components/AccountPanel.tsx   Sign-in, cloud sync, export and deletion UI
  lib/auth.tsx                  Account session context and ticket provider
  lib/api.ts                    Same-origin authenticated API client
  pages/
    Care.tsx                    Home care, Field Notes summary, world readiness
    World.tsx                   Entry, HUD, chat, interactions, map, demo tools
  components/
    WorldCanvas.tsx             React ↔ Three.js lifecycle
    WorldMap.tsx                27-zone map, minimap, discovery, POIs
    MeadowTrailCard.tsx         World objective progress, reward and replay UI
  world/
    petWellbeing.ts             Home → World care-state derivation
    useWorldDiscovery.ts        Discovery progress and persistence
    meadowTrail.ts              Authored three-step objective state and persistence
    useWorldPresence.ts         WebSocket snapshot/delta transport, reconnect, fallback
    worldAudio.ts               Weather, water, footstep and interaction audio
    worldData.ts                Zone, POI, resident, packet, snapshot contracts
  three/
    world.ts                    Players, pets, camera, interaction, LOD, sync
  desktopRoom.ts              Local Desktop Studio room shell and procedural surfaces
    firstPersonView.ts          First-person arms, cuffs, hands, action poses
    worldBuilders.ts            Environment, batching, weather, vegetation
    worldAssets.ts              GLB loading, tinting, accessories, skinning
    worldProps.ts               Curated CC0 prop loading and fallback replacement
server/
  world-server.mjs              Presence, interest, locks, meta, metrics
  auth-service.mjs              Magic links, OAuth, sessions, CSRF and cloud-save API
  auth-store.mjs                Atomic file store and optional Postgres adapter
  schema.sql                    Postgres account/save schema
scripts/
  world-smoke.mjs               Full Home → World Playwright test
  character-smoke.mjs           Fixed-camera character visual regression
  resolution-smoke.mjs          Adaptive-resolution test
  performance-smoke.mjs         FPS and rendering-budget regression
  save-smoke.mjs                Versioned save export/import/delete test
  onboarding-smoke.mjs          First-session objective persistence test
  meadow-trail-smoke.mjs        Authored World objective and reward persistence test
  quality-mode-smoke.mjs        Auto/detail/performance budget test
  ws-smoke.mjs                  Two-context WebSocket test
  ws-movement-smoke.mjs         Server speed, static/dynamic collision and identity guard test
  moderation-smoke.mjs         Queue, appeal, mute, ban and revoke test
  movement-feel-smoke.mjs      Coyote time, jump buffer, variable jump and surface test
  session-smoke.mjs            Refresh restoration and reconnect test
  export-world-collision-map.mjs  Generates the server authority collision/surface manifest
  db-backup.mjs / db-restore-drill.mjs  Checksummed database backup and restore evidence
  device-acceptance.mjs        Mobile emulation and operator evidence verifier
  soak.mjs                     Long-run FPS, memory and reconnect sampler
  monitor-smoke.mjs             Health and Prometheus metrics test
  auth-smoke.mjs                Account, cloud-save and authenticated WebSocket test
  account-ui-smoke.mjs          Browser sign-in, sync, restore and deletion test
  ws-load.mjs                   Configurable interest, delta, and backpressure load test
  fetch-external-assets.mjs     Reproducible Poly Haven catalog fetch pipeline
  validate-world-assets.mjs     GLB, skinning, clip, and triangle validation
```

## Requirement Matrix

See [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md).

Current snapshot:

- **248** verifiable requirements
- **185** implemented
- **34** partially implemented
- **29** still design/future work

The remaining work is concentrated in full dynamic-body server physics, moderation staffing and appeal policy, managed database failover evidence, real-device thermal/memory proof, production assets, terrain-aware navigation, long-running operator evidence, and commercial content tools. The account foundation is implemented but still needs operator verification for email, OAuth, TLS, and the target database.

See the [Step 5 product audit](docs/PRODUCT-AUDIT-STEP5.md), [accessibility notes](docs/ACCESSIBILITY.md), and [rollback runbook](docs/ROLLBACK-RUNBOOK.md) for the current release boundary and operator checklist.

## Open-Source Research

The open-source review is documented in [docs/OPEN-SOURCE-RESEARCH.md](docs/OPEN-SOURCE-RESEARCH.md). It catalogs roughly 100 GitHub and Hugging Face projects and separates reusable engineering patterns from visual inspiration.

Rendering and character decisions are also documented in [docs/REALTIME-3D-RESEARCH.md](docs/REALTIME-3D-RESEARCH.md).

## Deployment, Identity, and Capacity

The recommended low-cost hosting topology, measured capacity, stability checklist, GitHub OAuth strategy, minimal Postgres schema, and multi-agent simulation decision are documented in [docs/DEPLOYMENT-AND-IDENTITY.md](docs/DEPLOYMENT-AND-IDENTITY.md).

The included static-web + WebSocket-server container topology and reverse-proxy configuration are documented in [docs/CONTAINER-DEPLOYMENT.md](docs/CONTAINER-DEPLOYMENT.md).

In short: host the Vite client as static files, run the Node service as a persistent process, use managed Postgres for durable accounts and saves, keep guest mode for demos, configure email/GitHub secrets in the platform secret manager, and keep LLM agents off the authoritative frame loop. The account implementation is documented in [Accounts And Cloud Saves](docs/ACCOUNTS-AND-CLOUD-SAVES.md).

## Visual Audit

A deliberately critical quality review is kept in [docs/VISUAL_AUDIT.md](docs/VISUAL_AUDIT.md).

A 64-item player-facing pain-point backlog with priorities and next acceptance checks is kept in [docs/PRODUCT-BACKLOG.md](docs/PRODUCT-BACKLOG.md).

The latest cross-route functional audit and CHI/UIST/CSCW-informed UX decisions are recorded in [docs/HCI-PRODUCT-AUDIT-2026-11-30.md](docs/HCI-PRODUCT-AUDIT-2026-11-30.md).

A stricter 50-gate release audit covering onboarding, gameplay, asset quality, surface grain, social safety, identity, and operations is kept in [docs/PM-CRITICAL-AUDIT-50.md](docs/PM-CRITICAL-AUDIT-50.md).

The repository cleanup, algorithmic optimizations, payload reduction, and launch-distance estimate are documented in [docs/ENGINEERING-AUDIT.md](docs/ENGINEERING-AUDIT.md).

A critical commercial comparison covering art, animation, physics, water, networking, identity, operations and content scale is documented in [docs/COMMERCIAL-GAP.md](docs/COMMERCIAL-GAP.md).

The frame-time, visual-LOD and multiplayer load-shedding budgets are documented in [docs/PERFORMANCE.md](docs/PERFORMANCE.md).

The long-range roadmap and runtime-admission gate are documented in [docs/LONG-RANGE-ROADMAP.md](docs/LONG-RANGE-ROADMAP.md).

Audio and model acceptance findings are recorded in [docs/AUDIO-MODEL-ACCEPTANCE-2026-11-26.md](docs/AUDIO-MODEL-ACCEPTANCE-2026-11-26.md).

Recent rendering papers and the methods intentionally not adopted are reviewed in [docs/RENDERING-METHODS-2026-11-26.md](docs/RENDERING-METHODS-2026-11-26.md).

The complete save, onboarding, identity, movement, quality, asset and operations pass is recorded in [docs/ITERATION-2026-11-26.md](docs/ITERATION-2026-11-26.md).

The standalone Pittura scene archive and duplicate policy are documented in [Pittura Scene Archive](docs/PITTURA-SCENES.md). Open `/scene-lab` in the running app for the preview gallery. The staged promotion plan is documented in [Pittura Integration Plan](docs/PITTURA-INTEGRATION-PLAN.md).

External asset acceptance, provenance, rejected candidates and runtime budgets are documented in [docs/EXTERNAL-ASSET-POLICY.md](docs/EXTERNAL-ASSET-POLICY.md).

This is still not a market-ready product. The world is primarily procedural low-poly art, and the characters remain generated skinned assets without hand-sculpted detail, production UVs, facial blend shapes, cloth simulation, a complete NavMesh, or a hand-authored animation state machine.

## Blender Assets

```text
3 player variants: 45 bones, 14 clips each
10 Home species:   shared with the World renderer
4 optional world-pet rigs: 43 bones, 12 clips each
```

```bash
npm run assets:build
npm run assets:optimize
npm run assets:external
npm run check:compression
npm run validate:assets
```

See [docs/ASSET_PIPELINE.md](docs/ASSET_PIPELINE.md), [docs/ANIMATION_SYSTEM.md](docs/ANIMATION_SYSTEM.md), and [scripts/blender/README.md](scripts/blender/README.md).

## Repository Operations

- CI runs English-only checks, lint, production build, asset validation, account/cloud-save smoke tests, and a 64-client WebSocket protocol/backpressure test.
- Dependabot tracks npm and GitHub Actions updates weekly.
- `CONTRIBUTING.md` and `SECURITY.md` define repository language, verification, and disclosure expectations.

## Known Boundaries

- Accounts and cloud saves are implemented locally and can switch to Postgres, but email/OAuth delivery, managed database failover, TLS, privacy review, and real staging verification remain operator work.
- The WebSocket server validates speed, zones, static collisions, dynamic actor separation and vertical jump envelopes against a generated manifest; moving-prop physics and replayable movement commands remain future work.
- Interest management uses zone and radius bucket indexes backed by exact distance checks; capacity remains 64 clients with no transparent sharding.
- The world is course-scale content, not a seamless MMO.
- Player and pet assets use generated low-poly meshes and lack hand-sculpted detail, production UVs, facial shape keys, cloth, and advanced secondary motion.
- Home-world identity now matches all 10 species. The remaining animation gap is that the shared Home models use a procedural world-action layer instead of per-species production skeletal clips.
- Pet movement uses an A* navigation grid, separation and collision push-out; it is not a polygon NavMesh and does not yet provide full slope/foot IK.
- Chat has length/rate/server limits plus a moderation queue, appeals and mute/kick/ban controls; operator staffing and jurisdiction-specific policy remain open.
- Most architecture remains open procedural scenery. Curated CC0 props improve focal areas, but the full world does not yet meet commercial close-up asset standards.

## Asset Credits

- `public/models/downloaded-assets-credits.txt`
- `public/models/bitsy.LICENSE.txt`
- `public/models/chubby_cat.LICENSE.txt`
- `public/models/open-mouth/README.md`
- `assets/external-assets.json` and `docs/EXTERNAL-ASSET-POLICY.md` for CC0 Poly Haven props
