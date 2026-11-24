# Visual Quality Audit

This document is deliberately critical. Adding systems does not automatically make the result look production-ready.

## Comparison

| v1 — shared world MVP | v2 — expanded social world |
|---|---|
| ![World v1](screenshots/world-v1.jpg) | ![World v2](screenshots/world-v2.jpg) |

## What improved in v2

- World footprint increased from roughly 50m to roughly 70m and from 8 to 12 zones.
- Straight rectangular paths replaced with curved ribbon paths.
- Welcome Plaza composition, terrain texture and ground dressing improved.
- Added Wildflower Rise, Sunset Orchard, Great Oak and Willow Creek.
- Added procedural grass, flowers, clouds, rain, fireflies, drifting butterflies and atmospheric sky gradient.
- Player bodies replaced with hierarchical articulated rigs and per-player palettes/hair styles.
- Added gait, knee/elbow motion, breathing, blinking, head tracking and speaking mouth animation.
- Pets gained soft shadows, coloured aura rings, footstep dust and mood particles.
- Chat now produces a 3D speech bubble above the character rather than only a UI toast.
- Added post-processing and adaptive quality for lower frame rates.
- Added dedicated camera approach points for every landmark.

## Still not market quality

### Severity 1 — must replace before claiming premium quality

1. **No Blender-authored skinned character assets.** The player rig is hierarchical rigid-body geometry, not a weighted skin with real bone deformation.
2. **No professional animation clips.** Movement is procedural and readable, but lacks hand-authored walk cycles, facial acting, weight shifts and social micro-animations.
3. **Existing pet sculpts are reused from Home.** Not all species have a face/tail/ear hierarchy that can support gaze, expressions or outfit deformation.
4. **World art remains procedural.** Curved paths and new zones help, but props still repeat primitive silhouettes and lack authored texture storytelling.
5. **No production navigation mesh.** Pet pathing is steering and teleport recovery, not navmesh/path graph with dynamic obstacles.

### Severity 2 — visible quality gaps

6. Some nameplates and zone signs still compete with characters at certain camera angles.
7. Trees and foliage use limited silhouette variation.
8. Water is a transparent surface without depth interaction, foam or quality reflections.
9. Lighting is a single authored daylight family; interior/indoor lighting is absent.
10. Animation transitions rely on procedural interpolation rather than authored blend trees.
11. No ambient dialogue, birdsong, footsteps, water or crowd audio.
12. UI density on small screens still needs a dedicated mobile usability pass.
13. Pier/bridge details are coherent at gameplay distance but not close-up inspection quality.
14. Some NPCs can cluster around the plaza at the same time.

### Severity 3 — full product scale

15. No seamless multi-process world or interest management.
16. No server-validated interaction authority.
17. No avatar body/face customization implemented in the UI.
18. No content authoring tool for placing POIs, activities or event triggers.
19. No automated art-pipeline validation.
20. No LOD generation and draw-call budget enforcement for character assets.

## Next visual acceptance bar

The next pass should not be accepted unless it delivers:

- real `.blend` source assets;
- real glTF skinning and animation clips;
- at least 3 player body variants and 4 pet species;
- facial animation for speech and petting reactions;
- near/mid/far animation LOD;
- no unweighted vertices or missing sockets;
- authored modular environment kit for the first four hero zones;
- 45–60 FPS on the target demo machine;
- committed before/after screenshots;
- no regression in two-tab presence, remote pet selection, chat, weather or activity tests.

See [ASSET_PIPELINE.md](ASSET_PIPELINE.md) and [NEXT_PROMPT.md](NEXT_PROMPT.md).
