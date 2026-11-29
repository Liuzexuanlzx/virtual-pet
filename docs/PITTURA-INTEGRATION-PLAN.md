# Pittura Integration Plan

The standalone Pittura HTML scenes are visual source material, not production runtime modules. They are promoted in strict order so that every step has a testable product result.

## Step 1: Scene Lab Preview

Status: implemented in the Scene Lab preview slice.

Deliverables:

- `/scene-lab` gallery listing all six standalone prototypes;
- `/scene-lab/:sceneId` full-screen viewer with a safe route back;
- development URLs served from `outputs/`;
- production build copies all six prototypes into `dist/pittura/`;
- scene archive integrity check and browser smoke test;
- Help entry explaining that these are previews, not shared-world state.

Acceptance:

- `npm run verify` passes;
- `npm run smoke:scenes` passes;
- six scene URLs return standalone HTML;
- `dist/pittura` contains all six outputs;
- Scene Lab works without changing Home or World state.

## Step 2: Desktop Pet Room In Home

Status: implemented.

Implemented premises:

- local `buildDesktopRoom()` Three.js scene factory;
- existing skinned Home pet, feeding, sleeping and care state remain in `RoomScene`;
- persisted `roomTheme`, wall finish and floor tone in the existing save;
- furniture overlap guard and bounded camera zoom;
- English Home Studio controls;
- fixed-camera Studio visual regression: `docs/home-qa/reference/studio-room.jpg`.

Acceptance:

- Home visual regression passes;
- save/restore and feeding still pass;
- mobile frame budget passes;
- no second WebGL renderer remains active during the World route.

## Step 3: Summer Jacaranda Station In World

Status: implemented.

Implemented premises:

- stable `jacaranda-station` zone and POI in the then-23-zone world;
- local Three.js station build with platform, tram, canopy, rails, lamps, benches and Jacaranda trees;
- static batching through the existing environment pipeline;
- colliders for the tram, trees, benches and station structure;
- preserved pet following, jumping and two-client WebSocket presence;
- map travel point and camera framing added;
- no CDN import in the playable world runtime.

Acceptance:

- fixed-camera visual captures pass;
- zone travel and multiplayer correction tests pass;
- environment mesh, triangle and frame-time budgets pass;
- desktop and mobile smoke tests pass.

## Step 4: Remaining Seasonal Scenes

Status: in progress. Spring Art Studio, Autumn Maple Island and Winter Hot Spring are implemented; Sakura Waterside Room stays blocked until the latest scene passes its full acceptance gate.

Promote one scene at a time in this order:

1. Spring Art Studio - implemented in `spring-art-studio`
2. Autumn Maple Island - implemented in `autumn-maple-island`
3. Winter Hot Spring - implemented in `winter-hot-spring`
4. Sakura Waterside Room - blocked

Each promotion uses the Step 3 runtime contract and must pass the same acceptance gates before the next scene begins.

## Step 5: Product Audit

Status: blocked.

Final checks:

- Windows, macOS, desktop browser and mobile browser;
- no CDN dependency in the playable build;
- no second renderer or duplicated pet simulation;
- persistence and account sync;
- multiplayer interest filtering and scene transitions;
- performance p95 and memory budgets;
- moderation, accessibility and rollback documentation.
