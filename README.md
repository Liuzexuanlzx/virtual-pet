# Virtual Pet

A course-project prototype of a shared 3D virtual pet world built with React, TypeScript, Three.js and Vite.

Players care for a companion in a private Home, then take the same pet into **Sunny Meadow**, a single public social space with other players, resident pets, interactions, chat, a world map, weather and shared activities.

> This is a course prototype, not a production MMO. Multiplayer currently works between browser tabs on the same origin through `BroadcastChannel`. No account, external database or commercial service is required.

![Virtual Pet Home](docs/screenshots/home.jpg)

![Virtual Pet entry screen](docs/screenshots/entry.jpg)

## Implemented experience

- **Home → World carry-over**: pet species, colours, outfit and saved care profile appear in the world.
- **One shared world**: no room list or private-room flow.
- **Local live multiplayer**: open the same `/world` URL in two tabs to join as two players.
- **Twelve-zone, roughly 70m 3D meadow**: Welcome Plaza, Sunny Meadow, Play Garden, Quiet Rest, Ripple Pond, Little Stage, Memory Corner, Whisper Grove, Wildflower Rise, Sunset Orchard, Great Oak and Willow Creek.
- **Twelve deterministic resident pairs**: world residents follow clock-based patrol routes so tabs do not invent different versions of the same NPCs.
- **Player movement**: WASD / arrows, Shift to run, drag to orbit, wheel to zoom.
- **Articulated player rigs**: hierarchical joints, distinct skin/hair/outfit palettes, gait, blink, head tracking and speaking mouth motion.
- **Pet personality pass**: gaze tracking where the pet rig supports it, soft shadows, coloured auras, motion dust and occasional mood particles.
- **Atmosphere and post-processing**: procedural sky, clouds, drifting butterflies, instanced grass/flowers, soft bloom, adaptive quality and reduced-motion support.
- **Pet behaviour**: follow, recall, autonomous wandering, mood animation and remote appearance synchronization.
- **Social interaction**: select nearby players and pets, pet, wave, play, permit/deny petting, block/report and interaction locks.
- **World map**: live player/pet markers, twelve zones, landmark icons, descriptions, waypoints and prototype travel.
- **Chat**: nearby and world channels, quick phrases, 3D speech bubbles above the speaker, character limit, rate limit and local blocking.
- **Activities and environment**: shared fetch challenge, four weather/time states, rain particles and lantern-night fireflies.
- **Photo mode**: hide HUD clutter and download the current 3D frame as PNG.
- **Course debug console**: teleport, weather, recall and full world reset.
- **Automated visual/functional smoke test**: two-tab presence, chat, weather, petting and shared activity.

## Screenshots

| Shared meadow | World map |
|---|---|
| ![World](docs/screenshots/world.jpg) | ![Map](docs/screenshots/map.jpg) |

| Remote pet selection | 3D speech and chat |
|---|---|
| ![Selected pet](docs/screenshots/selected.jpg) | ![Chat](docs/screenshots/chat.jpg) |

| Pet interaction | Shared fetch activity |
|---|---|
| ![Interaction](docs/screenshots/interaction.jpg) | ![Activity](docs/screenshots/activity.jpg) |

## Run locally

```bash
npm install
npm run dev
```

Open:

```text
http://127.0.0.1:3000/
```

Home is the private care space. Use **Take your companion outside** or navigate to:

```text
http://127.0.0.1:3000/world
```

### Test the shared world

1. Enter the meadow with a nickname in the first tab.
2. Open `/world` in a second tab.
3. Enter a different nickname.
4. Both tabs should show the same online count and each other in the plaza.
5. Walk together, chat, change weather and try the shared fetch activity.

The **Second window** button in the World help panel opens a second tab for the course demo.

## Controls

| Action | Control |
|---|---|
| Move | `WASD` or arrow keys |
| Run | `Shift` |
| Look | Drag on the 3D canvas |
| Zoom | Mouse wheel |
| Select player/pet | Click the 3D model or use Nearby |
| Open map | `M` or Map button |
| Open chat | `C` or Chat button |
| Close overlay | `Esc` |
| Mobile move | On-screen D-pad |

## Validation

Production build and lint:

```bash
npm run lint
npm run build
```

With the dev server running, the browser smoke test checks:

- entry screen renders;
- two tabs join and online count increases;
- petting a nearby companion works;
- world chat crosses tabs;
- weather changes cross tabs;
- map travel works;
- shared fetch score crosses tabs;
- no browser console/page errors occur.

```bash
npm run smoke:world
```

Screenshots and the current pass/fail evidence are written to `/tmp/virtual-pet-check` by default. `node scripts/visual-check.mjs` is the smaller entry/world-only visual check.

## Project structure

```text
src/
  App.tsx                     App shell, Home routes and full-screen world route
  pages/
    Care.tsx                  Private Home care loop
    World.tsx                 Shared-world HUD, chat, interactions and debug tools
  components/
    WorldCanvas.tsx           React ↔ Three.js world lifecycle
    WorldMap.tsx              Full map, minimap and POI navigation
  world/
    worldData.ts              Zones, POIs, residents, packet and snapshot types
    useWorldPresence.ts       Same-origin multiplayer presence layer
  three/
    pet.ts                    Existing procedural/GLB companion system
    world.ts                  Player, pet, camera, interaction and replication logic
    worldBuilders.ts          Code-generated meadow, props, weather and avatar assets
docs/
  REQUIREMENTS.md             202 tracked requirements
  ARCHITECTURE.md             Prototype architecture and scaling path
  DEMO.md                     Suggested 7-minute course demonstration
  screenshots/                Generated validation screenshots
scripts/
  world-smoke.mjs             Playwright functional/visual smoke test
```

## Requirement tracking

See [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md).

Current requirement matrix snapshot:

- **202** tracked requirement-level items
- **136** implemented in the prototype
- **32** partial/simulated
- **34** planned or design-only

The remaining items are mainly production-scale systems: authoritative networking, interest management, sharding, full navigation meshes, moderation services, persistent social relationships and large-scale load testing.

## Visual audit

The project keeps a blunt quality review in [docs/VISUAL_AUDIT.md](docs/VISUAL_AUDIT.md), including a v1/v2 screenshot comparison and the remaining gaps that prevent it from being called market quality.

## Technical architecture

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). For the production asset route, see [docs/ASSET_PIPELINE.md](docs/ASSET_PIPELINE.md). The next implementation prompt is in [docs/NEXT_PROMPT.md](docs/NEXT_PROMPT.md).

The important boundary is:

```text
Home: private local care and customization
World: public co-presence, interaction, social discovery and shared activities
```

The current client-to-client synchronization layer is deliberately small and replaceable. A production version should retain the same world/entity contracts while moving authority to a server with spatial partitioning and interest management.

## Known limitations

- No external WebSocket or authoritative game server.
- Player and pet bodies are still code-generated; there are no Blender-authored skinned character assets or animation clips yet.
- The world is expanded to roughly 70m for a stronger course demo, but it is not an MMO-scale open world.
- No account, cloud save or cross-device identity.
- No user-visible world sharding or large-scale capacity control.
- Pet movement uses steering and collision push-out rather than a full NavMesh.
- Chat filtering covers length and rate limits, not server-side content moderation.
- Humanoid and pet interactions are prototype animations, not a production animation graph.
- Some visually constructed zones are open set pieces rather than fully authored game levels.

## Asset credits

Existing companion model and texture credits remain in:

- `public/models/downloaded-assets-credits.txt`
- `public/models/bitsy.LICENSE.txt`
- `public/models/chubby_cat.LICENSE.txt`
- `public/models/open-mouth/README.md`
