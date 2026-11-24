# Next Visual Milestone — Ready-to-use Prompt

Use the text below as the next implementation prompt.

---

You are taking over the `virtual-pet` repository. The current project already has:

- a Home care loop;
- a shared `/world` route;
- same-origin multi-tab presence via `BroadcastChannel`;
- a 70m shared meadow with 12 zones;
- player movement, pet follow, interactions, chat, weather, a world map and a fetch activity;
- automated Playwright smoke tests and a 202-row requirements matrix.

The current visual quality is **not acceptable as a final product target**. It is a code-generated prototype: world avatars are low-detail procedural hierarchies, pet assets are reused from Home, most materials are simple, and there is no skinned animation or authored environment kit. Your job is to raise it to a coherent premium vertical slice, not to add more buttons.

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

1. **Blender character package**
   - 3 player body variants with 65–85-bone rigs;
   - 4 pet species with 30–50-bone rigs;
   - facial shape keys/bones and attachment sockets;
   - idle, walk, run, wave, pet, play, sit, sleep and speak clips;
   - LOD0/LOD1/LOD2 assets;
   - PBR materials within budget.

2. **Runtime animation system**
   - `AnimationMixer` per character;
   - crossfade state machine;
   - procedural head look-at and blink layer;
   - mouth motion while speaking;
   - network-friendly action state propagation;
   - animation update LOD by distance.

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

- Replace the current procedural avatar path with a loader that reads:
  - `/public/models/world/characters/*.glb`;
  - `/public/models/world/pets/*.glb`.
- Fall back to the current procedural avatar only if an asset fails to load.
- Use `SkeletonUtils.clone` for instanced skinned characters.
- Add an asset manifest with ID, path, clip names, LODs and sockets.
- Add a validation script that fails on missing clips, duplicate sockets, excessive materials and invalid scale.
- Add an animation regression test that exercises idle, walk, wave, pet, play and speak.
- Add a two-tab Playwright test that verifies remote player and remote pet interaction.
- Add FPS/draw-call/memory reporting to the debug console.
- Preserve a clean Git commit and update README, architecture, requirements and demo docs.

## Acceptance criteria

The work is not complete unless:

1. `npm run lint`, `npm run build` and `npm run smoke:world` pass.
2. Two tabs see each other and each other's pets.
3. The selected remote pet can be petted from the nearby list.
4. All character and pet models have real skeletal or equivalent articulated animation.
5. All 12 zones are reachable and visually distinct.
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
