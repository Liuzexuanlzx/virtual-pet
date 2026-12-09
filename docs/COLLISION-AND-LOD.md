# Collision And LOD

Visible geometry and collision footprint must agree. This document records the shared rules used by the browser scene and the authoritative WebSocket server.

## Actor Footprints

- Player collision radius: `0.38m`.
- Pet collision radius: `0.42 + size * 0.20m` after the pet size is clamped to `0.7-1.4`.
- A default-size pet therefore uses roughly `0.59-0.62m`, matching the world model's visible body width instead of the previous approximately `0.27m` point-sized collision.
- Browser and server import the same values from `server/actor-collision.mjs`.
- Companion separation uses the actual combined radii plus a small skin, so the pet may settle around `1.01m` from the player without visual overlap.

## First-Person Companion

- First-person pets are hidden within `3.7m` of the camera.
- The companion remains visible in third-person mode and to remote players.
- This prevents the enlarged, higher-quality pet body from blocking the first-person camera.

## Hero Trees

- `Island Tree 02` is used for the Great Oak, Whisper Grove, and three distant border focal points.
- Full-detail geometry is active within `20m`.
- Between `20m` and the fallback threshold, a four-view camera-facing impostor is used.
- The authored tree still keeps its original PBR foliage and branch materials.
- Leaf textures use a luminance cutout shader because the optimized JPEG leaf atlas has a black background but no alpha channel. This preserves the JPEG performance baseline without rectangular leaf planes.
- Hero-tree trunk colliders are sized per instance. The Great Oak uses a `1.15m` trunk collider and a `4.83m` camera occluder.

## Collision Verification

`smoke:world` verifies:

1. player collision radius is at least `0.37m`;
2. pet collision radius is at least `0.52m`;
3. no static or dynamic actor penetrations remain after scripted traversal;
4. companion follow remains between `1.0m` and `4.8m`;
5. first-person close pets are not rendered;
6. five authored hero-tree instances load.

The collision map is regenerated with `WORLD_URL=http://127.0.0.1:3000/world npm run world:collision-map` whenever static collider positions or radii change.
