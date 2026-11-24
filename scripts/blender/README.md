# Blender Asset Generation

Blender 5.3 is used for the world character pipeline.

## Generate assets

Run from the repository root:

```bash
npm run assets:build
```

Or separately:

```bash
blender --background --factory-startup --python scripts/blender/generate_player_assets.py
blender --background --factory-startup --python scripts/blender/generate_pet_assets.py
```

Generated files:

```text
public/models/world/characters/player_a.glb
public/models/world/characters/player_b.glb
public/models/world/characters/player_c.glb
public/models/world/pets/pet_fox.glb
public/models/world/pets/pet_rabbit.glb
public/models/world/pets/pet_bear.glb
public/models/world/pets/pet_cat.glb
public/models/world/source/*.blend
```

Validate the generated assets:

```bash
npm run validate:assets
```

The validation checks:

- glTF 2.0 binary header;
- at least one skin per asset;
- required animation clip names;
- material presence;
- `.blend` source presence;
- joint count and kilobyte totals.

## Current asset level

These are true Blender Armature + skinned-mesh assets with named animation actions. They are still generated, stylised meshes rather than hand-sculpted production characters. The next quality step is to replace the generated meshes with authored body/face/pet sculpts while keeping the existing rig, clip and runtime contracts.
