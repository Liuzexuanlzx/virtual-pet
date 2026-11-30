# Blender Animation Runtime

## Asset families

| Family | Files | Rig | Clips |
|---|---|---:|---|
| Player | `player_a/b/c.glb` | 45 bones | 14 |
| Optional world-pet rigs | `pet_fox/rabbit/bear/cat.glb` | 43 bones | 12 |

The default World pet is rendered from the same model and accessory rig as Home for all 10 species. World behavior uses `tickWorldPetRig()` for procedural locomotion and interaction states; the 43-bone pet GLBs are retained as a future skeletal-action upgrade path.

Movement is data-driven in `src/three/petMotion.ts`: Fox trots, Rabbit and Bunny hop, Bear and Chubby waddle, Calico prowls, Boo and Wisp hover, Axolotl wriggles, and Bitsy scurries. Each profile controls speed, gait rate, bob, sway, lean, float height, turn rate and tail cadence.

The runtime loader lives in `src/three/worldAssets.ts`.

## Mouth assets

The ten lightweight mouth meshes in `public/models/open-mouth/*.mouth.glb` are attached to the matching Home and World companion during feeding. They contain the cavity and tongue only; opening is a vertical mesh scale rather than a jaw-bone animation. Open `/model-lab` from Scene Lab or Help to inspect each isolated runtime asset in one WebGL viewport.

## Loading

- `GLTFLoader` loads each asset once and caches the parsed glTF.
- `SkeletonUtils.clone` creates independent skinned instances.
- Materials are cloned per instance so each player and pet can receive a unique tint.
- If loading fails, `WorldScene` keeps the existing procedural fallback.

## Player clip mapping

| World state | Blender clip |
|---|---|
| Idle | `Idle` |
| Walk | `Walk` |
| Run | `Run` |
| Jump | `Run` base clip + procedural airborne lean and first-person hand pose |
| Wave | `Wave` |
| Pet target | `Pet` |
| Play target | `Play` |
| Sleep | `Sleep` |
| Chatting while idle | `Speak` |
| Photo pose | `PhotoPose` |
| Cheer | `Cheer` |
| Dance | `Dance` |
| Point | `Point` |
| Throw | `Throw` |

## Pet clip mapping

| World state | Blender clip |
|---|---|
| Idle | `Idle` |
| Follow / walk | `Walk` |
| Run / fetch | `Run` |
| Sit | `Sit` |
| Sleepy | `Sleep` |
| Greeting / excited | `Greet` |
| Play | `Play` |
| Being petted | `Pet` |
| Speak | `Speak` |
| Dance | `Dance` |
| Beg / point | `Beg` |
| Pet trick | `Spin` |

## Overlay layer

After `AnimationMixer.update()`, the runtime adds:

- head look-at toward the nearest nearby entity;
- eye-bone blink on a per-character phase;
- speech state via the `Speak` clip and 3D speech bubble;
- movement dust and mood particles;
- a gravity-driven jump arc with grounded landing, detached ground shadow and low-obstacle clearance.

The head and eye adjustments are applied after the mixer update so authored clips remain the base layer.

## Animation LOD

- Under 24m: every frame.
- 24–38m: approximately 8 updates per second.
- Over 38m: approximately 3 updates per second.

This reduces the cost of 26 concurrent skinned characters while keeping nearby animation smooth.

## Validation

Run:

```bash
npm run validate:assets
npm run smoke:mouths
npm run smoke:world
```

The validator checks the glTF Skin, bone count, material list, required clips and source `.blend` presence. The Playwright tests check that `Walk`, `Pet`, `Speak` and replicated `Dance` become active in real browser contexts.

## Mesh construction

Each material shell is built from overlapping source volumes, then processed with:

1. voxel remesh to fuse intersections;
2. smoothing passes;
3. one Catmull-Clark refinement level;
4. target-driven decimation;
5. distance-weighted two-bone skin weights.

Current LOD0 budgets are about 28k triangles per player and 23k per pet.

## Next quality step

Replace generated meshes with hand-authored Blender sculpts while preserving these file, clip and runtime contracts. Add shape keys, sockets, textured PBR materials and mesh LODs before calling the character pipeline production-ready.
