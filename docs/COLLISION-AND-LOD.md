# Collision And LOD

Visible geometry and collision footprint must agree. This document records the shared rules used by the browser scene and the authoritative WebSocket server.

## Actor Footprints

- Player collision radius: `0.46m`, covering the torso, shoulders and animated arm sweep.
- Pet collision radius: `0.50 + size * 0.24m` after the pet size is clamped to `0.7-1.4`.
- A default-size pet therefore uses roughly `0.70m`, covering the visible ears, paws and tail silhouette.
- Browser and server import the same values from `server/actor-collision.mjs`.
- Static collision adds an `0.08m` skin. Actor-to-actor separation adds a separate `0.08m` skin. Both values match between the browser and authoritative server.
- `smoke:clearance` samples every moving NPC and pet during a ten-second run. It fails if any static, dynamic, waypoint or bounds penetration appears, or if the measured visual footprint overlaps another surface.

## First-Person Companion

- First-person pets are hidden within `3.7m` of the camera.
- The companion remains visible in third-person mode and to remote players.
- This prevents the enlarged, higher-quality pet body from blocking the first-person camera.

## Trees

- The current village scene uses the static instanced `vampire-hunter-tree-forest` replacement.
- Tree anchors that conflict with village buildings are excluded before instancing.
- The runtime currently renders 95 tree instances across 20 instanced meshes, plus grounded contact-shadow instances.
- Instanced tree transforms are world-fixed. Camera movement does not rotate or swap tree views.
- `smoke:trees` rotates the camera through a full circle and requires zero matrix drift for the static forest.
- The older eight-view atlas remains available as a fallback when the fantasy tree pack cannot load.
- Replacing tree visuals does not move registered trunk colliders, so navigation and collision contracts remain independent of the visual tier.

## Building Foundations

- Named near-field buildings record their world-space bottom compared with the local support surface during construction.
- The spring studio, both autumn pavilions, the winter house and the sakura house currently report zero foundation gap.
- The two distant hilltop landmarks now sit on generated crag meshes instead of floating at their former `9.5m` and `8.5m` elevations.
- `smoke:world` fails if any audited foundation gap exceeds `0.12m`.

## Collision Verification

`smoke:world` verifies:

1. player collision radius is at least `0.37m`;
2. pet collision radius is at least `0.52m`;
3. no static or dynamic actor penetrations remain during continuous movement;
4. the measured static clearance includes the animated body silhouette, not only the torso point;
5. companion follow remains between `1.0m` and `4.8m`;
6. first-person close pets are not rendered;
7. either the static fantasy forest or the legacy atlas fallback loads;
8. static tree matrices remain fixed through a full camera rotation;
9. the instanced forest excludes anchors that overlap village buildings;
10. all seven named building/landmark foundations remain within `0.12m` of their support surface.

The collision map is regenerated with `WORLD_URL=http://127.0.0.1:3000/world npm run world:collision-map` whenever static collider positions or radii change.
