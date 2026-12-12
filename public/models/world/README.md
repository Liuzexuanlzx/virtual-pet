# World Character Assets

These assets are generated with Blender 5.3 and exported as glTF 2.0 binary files.

```text
characters/
  player_a.glb
  player_b.glb
  player_c.glb
pets/
  pet_fox.glb
  pet_rabbit.glb
  pet_bear.glb
  pet_cat.glb
props/
  bench_painted.glb
  fantasy_tree_1.fbx
  fantasy_tree_branches.webp
  street_lamp_01.glb
  rock_07.glb
  island_tree_02.glb
  outdoor_table_chair_set_01.glb
  fern_02.glb
buildings/
  Barrels, houses, inn, mill, market stands and village dressing props
asset-manifest.json
```

Editable Blender sources live in `assets/blender-source/`, outside the public runtime tree.

Player clips:

```text
Idle, Walk, Run, Wave, Pet, Play, Sit, Sleep, Speak, PhotoPose, Dance, Cheer, Point, Throw
```

Pet clips:

```text
Idle, Walk, Run, Sit, Sleep, Greet, Play, Pet, Speak, Dance, Beg, Spin
```

Generate:

```bash
npm run assets:build
```

Validate:

```bash
npm run validate:assets
```

The `props/` catalog contains selected CC0 Poly Haven assets with embedded 1K PBR textures and Meshopt compression. The fantasy-tree RGBA mask is stored as WebP to preserve transparency within the payload budget. The 1K painted bench replaces the former 2K version. Selection rules, attribution, and size budgets are documented in `docs/EXTERNAL-ASSET-POLICY.md`.

Asset rules and production targets are defined in `docs/ASSET_PIPELINE.md` and `docs/ANIMATION_SYSTEM.md`.
