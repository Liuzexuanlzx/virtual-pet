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

- `Island Tree 02` is used for the Great Oak, Whisper Grove, and three distant border focal points.
- Full-detail geometry is active within `20m`.
- Between `20m` and the fallback threshold, an eight-view camera-facing impostor is used. Its atlas tile is locked after the first orientation instead of changing every 45 degrees of camera movement.
- Ordinary and seasonal trees use one instanced eight-view atlas forest: 105 instances and 210 triangles in one draw call. Each instance locks one atlas view and only performs a smooth camera-facing billboard rotation; it no longer switches to a different 45-degree image as the camera moves.
- `smoke:trees` rotates the camera through a full circle and requires zero atlas-view drift for the 105 ambient trees and every visible hero-tree impostor.
- The authored tree still keeps its original PBR foliage and branch materials.
- Leaf textures use a luminance cutout shader because the optimized JPEG leaf atlas has a black background but no alpha channel. This preserves the JPEG performance baseline without rectangular leaf planes.
- Atlas quads are aligned by the measured alpha silhouette (`14.5%` bottom padding), so the visible trunk base touches the ground rather than hovering above it.
- Hero-tree trunk colliders are sized per instance. The Great Oak uses a `1.15m` trunk collider and a `4.83m` camera occluder.
- Replacing fallback render geometry does not move tree colliders, so navigation and collision contracts remain independent of the visual LOD tier.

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
7. five authored hero-tree instances load;
8. the 105-instance atlas forest replaces the procedural canopy fallback;
9. tree atlas views remain locked through a full camera rotation;
10. all seven named building/landmark foundations remain within `0.12m` of their support surface.

The collision map is regenerated with `WORLD_URL=http://127.0.0.1:3000/world npm run world:collision-map` whenever static collider positions or radii change.
