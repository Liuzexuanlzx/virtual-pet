# Next Visual Milestone — Ready-to-use Prompt

Use the text below as the next implementation prompt.

---

You are taking over the `virtual-pet` repository. The current project already has:

- a Home care loop;
- a shared `/world` route;
- same-origin multi-tab presence via `BroadcastChannel`;
- a roughly 104m shared meadow with 16 zones;
- player movement, pet follow, interactions, chat, weather, a world map and a fetch activity;
- automated Playwright smoke tests and a 217-row requirements matrix.

The project now contains seven real Blender-generated skinned assets:

- 3 player variants with 21-bone rigs and 10 clips;
- 4 pet species with 24-bone rigs and 9 clips;
- runtime AnimationMixer crossfades, head look-at, blinking, speech and animation LOD;
- fused smooth surfaces with voxel remeshing, Catmull-Clark refinement and target decimation.

These assets are technically real, but visually still generated low-poly placeholders compared with a commercial product. Your job is to refine them into a coherent premium vertical slice: hand-sculpted silhouettes, facial shape keys, textured materials, authored secondary motion, LODs and stronger world art. Do not add more UI features.


## Hard scope

- Keep the single public world model; do not introduce user-facing rooms.
- Keep the course-compatible local multiplayer path functional.
- Do not break `/`, `/world`, the map, chat, interactions or the existing `world-smoke.mjs` tests.
- Use Blender or an equivalent DCC to produce real `.glb` assets.
- Commit source `.blend` files or clearly documented generation scripts, plus exported `.glb` files.
- Do not use unlicensed assets.
- Do not claim production readiness if the assets remain placeholders.

## Visual target

Create a **cozy, premium low-poly / stylised-realistic social pet world** with:

- strong silhouette language for each player and pet;
- readable facial expressions;
- coherent scale, materials and lighting;
- layered environment depth and no empty grass plain feeling;
- controlled bloom and soft shadows;
- a distinct social hub, play garden, quiet rest area, pond and two premium new landmarks.

Do not imitate a specific commercial game's copyrighted characters or UI. Compose an original direction.

## Priority deliverables

1. **Refine the Blender character package**
   - replace generated player meshes with hand-sculpted/retopologised bodies;
   - expand the rig to 65–85 bones with facial shape keys;
   - refine the four existing pet meshes and add the remaining six Home species;
   - authored hair, clothing and pet accessories with clean deformation;
   - textured PBR materials and UVs;
   - LOD0/LOD1/LOD2 meshes;
   - preserve the existing clip names and runtime contracts.

2. **Refine the runtime animation system**
   - preserve AnimationMixer crossfades and network action propagation;
   - add blend spaces for walk/run, turn lean and acceleration;
   - add procedural eye/head look-at constraints on top of authored clips;
   - add IK for feet, furniture sitting and paw placement;
   - add secondary motion for hair, ears, scarf and tail;
   - preserve animation LOD and introduce mesh LOD.

3. **Premium world art pass**
   - replace rectangular primitive paths with an authored modular path/terrain kit;
   - upgrade Welcome Plaza, Play Garden, Ripple Pond and Great Oak first;
   - add authored foliage, flowers, rocks, lamps, rope fences, bridge and photo corner;
   - maintain the remaining eight zones at LOD1 placeholder quality but visually coherent;
   - add environmental motion: water, petals, fireflies, birds and slight foliage sway.

4. **Visual systems**
   - soft shadow decals and footstep dust for all players/pets;
   - pet aura/mood particles;
   - 3D speech bubbles with safe distance and occlusion rules;
   - interaction VFX and reduced-motion variants;
   - adaptive postprocessing that preserves 45–60 FPS on the target machine.

5. **World expansion**
   - target a 70–90m playable map;
   - keep one logical world;
   - add six social hotspots and at least 20 POIs;
   - make the map art reflect the authored world layout.

## Required engineering

- Keep the existing glTF loader and procedural fallback:
  - `/public/models/world/characters/*.glb`;
  - `/public/models/world/pets/*.glb`.
- Preserve `SkeletonUtils.clone`, per-instance material tinting and `AnimationMixer` state changes.
- Extend the asset manifest with LOD paths, sockets, bone counts, texture sets and triangle counts.
- Extend validation to catch unweighted vertices, duplicate sockets, bad texture budgets and invalid scale.
- Expand animation regression coverage to all required clips.
- Add a two-tab Playwright test that verifies remote player and remote pet interaction.
- Add FPS/draw-call/memory reporting to the debug console.
- Preserve a clean Git commit and update README, architecture, requirements and demo docs.

## Acceptance criteria

The work is not complete unless:

1. `npm run lint`, `npm run build` and `npm run smoke:world` pass.
2. Two tabs see each other and each other's pets.
3. The selected remote pet can be petted from the nearby list.
4. All character and pet models use hand-authored skinned meshes with real deformation.
5. All 16 zones are reachable and visually distinct.
6. The initial camera composition frames a meaningful social scene, not the back of a sign or tree.
7. No major clipping occurs in idle, walk, sit, sleep, wave, pet or play poses.
8. Automated screenshots are committed for Home, entry, world, map, interaction, chat and activity.
9. README states the exact visual limitations that remain.
10. The final report lists asset sources, triangle counts, texture sizes and performance measurements.

## Final deliverable

Return:

- the implemented commit hash;
- before/after screenshots;
- test command output;
- current and remaining requirement counts;
- a concise honest assessment of whether the result is still a course prototype or a genuine production-quality vertical slice.
