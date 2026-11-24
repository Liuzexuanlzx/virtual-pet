# Visual Quality Audit

This document is deliberately critical. Adding systems does not automatically make the result look production-ready.

## Comparison

| v1 — shared world MVP | v4 — fused Blender characters |
|---|---|
| ![World v1](screenshots/world-v1.jpg) | ![World v4](screenshots/world-v4.jpg) |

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
- Added three Blender skinned player variants with 10 clips each.
- Added four Blender skinned pet species with 9 clips each.
- Added runtime AnimationMixer crossfades, material tinting, head look-at, blink and animation LOD.
- Added automated GLB validation and animation-state regression tests.
- Rebuilt player and pet shells with voxel fusion, smoothing, Catmull-Clark refinement and target decimation.
- Narrowed the rest-pose arm silhouette and replaced hard intersecting parts with distance-weighted two-bone deformation.
- Added edge lighting and a final sharpening pass to reduce blurry silhouettes.
- Raised butterflies above pet height to stop wing/mesh intersections.

## Resolved from the previous audit

- Real skinned Blender assets now exist.
- Player locomotion and social actions are clip-driven rather than only procedural.
- Four pet species now use rigged quadruped meshes.
- A repeatable Blender generation and validation pipeline is checked into the repo.

## Still not market quality

### Severity 1 — must replace before claiming premium quality

1. **The Blender meshes are generated low-poly stylised assets.** Fusion and soft weights remove most visible seams, but they still lack hand-sculpted anatomy, production UVs and authored facial detail.
2. **The animation clips are programmatically authored.** They need a human animator for weight, foot planting, acting, transitions and social nuance.
3. **Only four pet families exist.** Six Home species currently map to the nearest base family rather than having bespoke assets.
4. **World art remains mostly procedural.** Curved paths and new zones help, but the modular environment kit is not yet production quality.
5. **No production navigation mesh or IK.** Pet movement still uses steering, and feet/paws do not use authored IK.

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
