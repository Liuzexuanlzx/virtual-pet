# External Asset Policy

External art is used selectively. It improves close-range material quality without replacing the project's identity characters or turning the world into an inconsistent asset pack.

## Acceptance Rules

- Only CC0-1.0 assets from Poly Haven may enter the runtime catalog.
- Every asset must be listed in `assets/external-assets.json` with its author and canonical Poly Haven source URL.
- Runtime textures use 1K by default. A low-triangle, high-exposure prop may use 2K when its GPU cost is measured and its per-role file budget is raised explicitly.
- A selected asset must beat the procedural fallback at normal camera distance while staying inside its triangle, file-size, and draw-call budget.
- The procedural fallback remains in code and remains visible if loading fails.
- Character, pet, accessory, and Home identity assets stay first-party. External props cannot replace identity-bearing content.
- A replacement must preserve the existing collider or be accompanied by a corrected collider.
- Reused assets are repeated only as authored variation or intentional modular kits; a single hero prop must not be cloned across every matching slot.

## Current Catalog

| Asset | Author | Role | Runtime triangles | GLB size | Textures | Runtime codecs |
|---|---|---:|---:|---:|---:|---|
| Painted Wooden Bench | Kirill Sannikov | Plaza/rest hero benches and three Great Oak ring seats | 630 | 3.79 MiB | 3 x 2K PBR | 2 WebP + JPEG normal |
| Street Lamp 01 | Josh Dean | 5 fountain-area lamps | 30,610 | 0.74 MiB | 3 x 1K PBR | 2 WebP + JPEG normal |
| Rock 07 | Jenelle van Heerden | 6 pond and lake bank rocks | 14,844 | 3.23 MiB | 3 x 2K PBR | 2 WebP + JPEG normal |
| Island Tree 02 | Rob Tuytel, Rico Cilliers | Great Oak, Whisper Grove and three distant border focal trees | 57,151 | 6.42 MiB | 9 x 1K PBR | 9 JPEG |
| Outdoor Table Chair Set 01 | James Ray Cock | 1 plaza/market seating set | 9,828 | 0.54 MiB | 6 x 1K PBR | 4 WebP + 2 JPEG normals |
| Fern 02 | Rob Tuytel | Near-ground fern accents | 6,232 | 0.51 MiB | 3 x 1K PBR | 3 WebP |
| Shrub 01 | Rico Cilliers | 3 flower-forward hero shrubs | 22,884 | 1.09 MiB | 3 x 1K PBR | 3 WebP |
| Grass Medium 02 | Rico Cilliers | 8 close-range grass clumps | 7,842 | 0.26 MiB | 3 x 1K PBR | 3 WebP |
| Rock 09 | Jenelle van Heerden | 3 moss-and-stone accents | 12,416 | 0.94 MiB | 3 x 1K PBR | 3 WebP |

The lamp and rock are hero assets because their silhouette or surface response is visible from the main first-person route. Ordinary benches, rocks, and lamps outside those focal areas continue to use batched procedural geometry.

`Island Tree 02` is downloaded at roughly 1.76 million source polygons and simplified during ingestion to about 57k runtime triangles. Five deliberate focal trees retain full geometry within 20m. An eight-view, 512px-per-view atlas generated from the same CC0 asset now supplies one instanced camera-facing forest for 105 ordinary and seasonal trees; green, purple, autumn and sakura canopy variants share one draw call. The procedural tree hierarchy remains as the failure fallback and is removed from the render graph only after the atlas is ready.

The optimized leaf atlas has a black background rather than alpha. Runtime materials therefore discard black pixels by luminance instead of rendering the full rectangular leaf cards; those cards do not cast rectangular shadows.

## Rejected Candidates

- `tree_small_02`: approximately 4.65 million triangles. The silhouette improvement does not justify the frame-time and memory cost.
- `stone_01`: approximately 72,000 triangles. It is unsuitable for repeated shoreline placement under the current instancing and draw-call budget.
- `rock_moss_set_02`: remained near 36,000 triangles after simplification and exceeded the moss-rock budget. `rock_09` provides the same visual role at 12,416 triangles.
- `fir_sapling_medium`: approximately 78 MB of 1K source data and excessive mesh density for a repeated ground-cover role.

## Pipeline

```bash
npm run assets:external
npm run validate:assets
```

`assets:external` downloads the selected glTF source packages into `.cache/external-assets/`, writes self-contained GLBs to `public/models/world/props/`, welds vertices before simplification, and applies Meshopt compression. The cache is git-ignored; only the manifest, reproducible fetch script, and final runtime GLBs are committed.

`validate:assets` rejects:

- non-CC0 manifests or non-Poly Haven source URLs;
- missing or externally referenced textures;
- GLBs without PBR materials, embedded images, or Meshopt compression;
- assets above the per-role file-size and triangle budgets;
- runtime codecs that disagree with the manifest's declared compression policy;
- unsafe output paths or duplicate catalog IDs.

## Runtime Contract

- External props load asynchronously after the fog and collision layout are ready.
- A failed request leaves the procedural fallback untouched.
- External meshes cast and receive shadows and use anisotropic 1K/2K textures according to their measured role budget.
- WebP is used for color/ORM textures where it reduces payload; normal maps remain JPEG to avoid lossy normal distortion. `npm run assets:textures:props` reproduces the transform and honors `textureCompression: "jpeg"` manifest exceptions.
- `Island Tree 02` keeps all nine source JPEG textures. A same-build Metal A/B run measured lower frame p95 than WebP even with every other prop still compressed, so it is an explicit performance exception rather than an accidental omission.
- Lamp replacements hide only the fallback mesh hierarchy; the original point light remains active for predictable lighting.
- Rocks inherit the fallback location and target diameter, then are re-grounded from their own bounds.
- Background tabs pause world updates and composer rendering so a second world tab does not monopolize the GPU.

## Ground Vegetation Extension

`fern_02` is a 1K CC0 Poly Haven ground fern. It is budgeted at 20k triangles and 4 MiB, uses Meshopt compression, and is used as a non-shadow-casting near-ground accent. The downloader skips already complete cache files and supports `EXTERNAL_ASSET_IDS` for incremental fetches.

The same extension now includes a flower-forward shrub, a close-range grass clump and a lower-cost moss rock. The procedural fallback for each slot is created before the asynchronous GLB swap, so the scene remains complete when a network request or decoder fails.

`npm run smoke:world-props` enters the live world and verifies every external role, including the three vegetation additions, has at least one loaded runtime replacement. The full `smoke:world` run also includes those counts before exercising movement, chat and interaction.
