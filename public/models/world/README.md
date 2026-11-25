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
source/
  player_a.blend
  player_b.blend
  player_c.blend
  pet_fox.blend
  pet_rabbit.blend
  pet_bear.blend
  pet_cat.blend
asset-manifest.json
```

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

Asset rules and production targets are defined in `docs/ASSET_PIPELINE.md` and `docs/ANIMATION_SYSTEM.md`.
