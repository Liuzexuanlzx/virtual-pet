# Visual Language

Virtual Pet uses one warm storybook-soft visual language across the room, companion previews and the shared world. Weyrdlets 2.0 is a high-level mood reference for soft toy-like companions and tactile UI; its assets, layouts and characters are not copied.

## Principles

1. **One companion, one material world.** The pet should keep recognizable proportions, softness and color response in Home, Meadow and previews.
2. **Painted rather than photoreal.** Surfaces favor matte, low-frequency detail, rounded silhouettes and readable color blocks.
3. **Soft depth.** Shadows should ground objects without making the scene dark or muddy.
4. **Warm green continuity.** Sage, linen, cream, clay and blossom tones connect the room to the meadow.
5. **Detail follows the journey.** Hero locations and the companion carry detail; background props use simpler materials and geometry.

## Signature Palette

| Role | Value | Use |
|---|---|---|
| Cream | `#f6f0e2` | sky warmth, paper, highlights |
| Linen | `#e9e0cf` | room surfaces, paths |
| Sage | `#7f9b74` | primary foliage and positive actions |
| Deep sage | `#45634f` | text accents and grounded foliage |
| Grass | `#9fb87b` | sunlit terrain |
| Moss | `#6e8b68` | shade and distant foliage |
| Water | `#5b9d98` | ponds and shoreline surfaces |
| Deep water | `#39717b` | lake depth and coast contrast |
| Clay | `#c98668` | warmth, food, furniture accents |
| Peach | `#e6b49f` | soft secondary warmth |
| Blossom | `#dab0b8` | seasonal accents |
| Sun | `#f1ca83` | key light and reward highlights |

The palette is defined in `src/three/artDirection.ts` and consumed by the renderer setup, world weather and preview scenes.

## Renderer Contract

- ACES filmic tone mapping.
- sRGB output.
- Exposure stays within the shared `STORYBOOK_ART.lighting` range.
- Preview scenes use the same renderer setup as the main world.
- Water roughness starts at `0.3`; opaque or highly metallic water is avoided.
- Painted surfaces use high roughness; cloth uses near-diffuse roughness.

## UI Contract

- Meadow Cream is the signature default palette.
- Alternate palettes remain available in Settings and do not change layout or hierarchy.
- Primary navigation and the journey guide use the same rounded display face.
- Main screens avoid exposing palette switching; the page itself should feel visually settled.
- Rounded cards and controls share a consistent soft lift rather than mixing flat, glass and neumorphic surfaces.

## Review Checklist

1. The same pet remains recognizable between Home and Meadow.
2. Room and meadow lighting feel like the same time of day.
3. New props use the signature palette or a deliberate local accent.
4. Water reads as shallow/deep through color and shoreline treatment, not just a flat blue plane.
5. No scene introduces a second unrelated UI style.
