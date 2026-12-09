# Water System

Water is a stylized, physically grounded surface rather than a flat blue plane or a full real-time fluid simulation.

## Runtime Layers

1. **Base PBR surface.** A `MeshStandardMaterial` keeps scene lighting, weather response, fog and distance rendering consistent with the rest of the world.
2. **Two flow scales.** The primary bump map scrolls slowly while a cloned roughness map uses a different repeat and offset, preventing the water from looking like one sliding texture.
3. **Fresnel wash.** A shared shader hook brightens grazing angles and blends in the scene-specific water tint.
4. **Soft sparkle.** Low-amplitude moving wave combinations create sparse highlights without adding full screen-space reflection cost.
5. **Shore and impact layers.** Foam bands pulse near the bank, while expanding ripple rings mark moving surfaces and fountain impacts.

## Shared Implementation

`src/three/waterMaterial.ts` applies the same material hook to:

- the central Sunny Meadow pond and fountain;
- the Autumn Maple Island mirror lake;
- the Winter Hot Spring pool;
- the Sakura Waterside stream;
- Willow Creek;
- the smaller garden water surfaces.

The hook preserves the existing `MeshStandardMaterial` API because collision, swimming, audio proximity and smoke tests depend on the current water contract. It does not alter collider geometry or swim areas.

## Visual Intent

- Shallow water is lighter and greener; deeper water shifts toward blue-green.
- Warm scenes receive peach or golden highlights.
- Sakura water receives a restrained pink highlight rather than a fully pink surface.
- Reflections are suggested with Fresnel and weather lighting; the renderer does not pay for a second full scene reflection pass.

## Acceptance

- `smoke:world` requires at least five styled water materials, the depth layer, animated bump scale, foam bands and ripple meshes.
- `smoke:winter` and `smoke:sakura` verify scene-specific water and interaction behavior.
- `smoke:performance` keeps the 30-zone hardware p95 below 30 ms while accounting for the extra shader operations.
