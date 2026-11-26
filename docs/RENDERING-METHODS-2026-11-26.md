# Rendering Method Review

Assessment date: 2026-11-26

Scope: recent real-time rendering methods relevant to a browser-based Three.js virtual pet world. The goal is to improve visual quality without assuming a native GPU renderer, compute shaders, ray tracing, or an offline neural-rendering pipeline.

## Decision Summary

The project should use a **hybrid stylised renderer**, not a neural-rendering prototype:

- procedural geometry for editable gameplay objects;
- CC0 authored hero props where close-up quality matters;
- one-time environment lighting probes;
- cached material detail and LOD budgets;
- lightweight procedural audio plus event cues.

The project should not replace the interactive renderer with Gaussian Splatting, NeRF, or a neural material model for the course build. Those methods can inspire future visual references, but would add preprocessing, storage, sorting, and runtime costs without improving collision or gameplay state.

## Recent Work Reviewed

| Work | Venue / year | Relevant idea | Project decision |
|---|---|---|---|
| [3D Gaussian Splatting for Real-Time Radiance Field Rendering](https://arxiv.org/abs/2308.04079) | SIGGRAPH 2023 / TOG | Explicit real-time radiance-field representation and clusterable scene representation | Reference for distant background splats, not a replacement for editable characters/props |
| [Virtualized 3D Gaussians](https://arxiv.org/abs/2505.06523) | SIGGRAPH 2025 | Cluster-based hierarchical LOD with virtualized rendering | Validates the need for cluster/LOD budgets; current build uses distance and material batching |
| [Reshadable Impostors with Level-of-Detail for Real-Time Distant Objects Rendering](https://doi.org/10.1111/cgf.70183) | Computer Graphics Forum 2025 | Impostor LOD for distant objects | Direction for tree/vista LOD; current build uses distance culling and bounded detail |
| [Neural Super-Resolution for Real-Time Rendering with Radiance Demodulation](https://doi.org/10.1109/CVPR52733.2024.00417) | CVPR 2024 | Separate low-resolution rendering from illumination-aware upscaling | Inspired the existing dynamic resolution + sharpen path; a learned upscaler is too expensive for this WebGL prototype |
| [Real-time Neural Appearance Models](https://doi.org/10.1145/3659577) | TOG 2024 | Learned hierarchical appearance textures with efficient importance sampling | Future material pipeline reference; current build uses procedural normal maps and CSS/GLB PBR |
| [GI-1.0: A Fast and Scalable Two-level Radiance Caching Scheme](https://arxiv.org/abs/2310.19855) | 2023 research | Two-level radiance caching for real-time indirect illumination | Inspired the one-time static environment probe; no per-frame ray tracing in the browser |
| [Neural Texture Block Compression](https://doi.org/10.2312/mam.20241178) | 2024 research | Compact learned texture representation | Future bandwidth optimization; current build keeps 1K/2K embedded textures and Meshopt geometry |
| [WATER: Watertight Tessellation for Real-Time Pixel-Accurate Rendering of Large-Scale Surfaces](https://doi.org/10.1145/3763317) | TOG 2025 | Tessellation and watertight surface rendering | Not appropriate for small stylised ponds; current transparent depth layer + bump/ripples is lower cost |
| [Virtual Pets: Animatable Animal Generation in 3D Scenes](https://arxiv.org/abs/2312.14154) | 2023 research | Learned animal motion and scene-aware 4D representation | Research reference for future authored pet motion; not a deterministic multiplayer rig replacement |
| [StopThePop: Sorted Gaussian Splatting for View-Consistent Real-time Rendering](https://doi.org/10.1145/3658187) | TOG 2024 | Sorting and view-consistent splat rendering | Relevant only if background Gaussian assets are introduced later |

### ACM MM finding

The initial ACM MM search did not surface a more directly applicable browser real-time 3D method than the SIGGRAPH/TOG/CVPR work above. ACM MM has relevant neural reconstruction and multimedia work, but adopting it would still require a separate model-training and delivery pipeline. It is not the best next step for this course build.

## What Was Actually Implemented

### 1. One-time environment probe

A 64px cube render target is baked at startup and at low frequency after weather changes. It gives water, rocks, wood and character materials a scene-derived reflection/ambient term without adding a per-frame ray-tracing pass. Debug evidence from `smoke:world`:

```json
{
  "environmentProbe": true,
  "environmentProbeBakes": 4
}
```

This is inspired by the radiance-caching direction, but deliberately simplified for WebGL.

### 2. Organic procedural vegetation

Tree canopy cores now use deterministic vertex displacement, varied scale and per-core tone instead of identical regular icosahedra. Cloud groups use eight seeded variants, 64 puffs, vertex-color shading and independent transforms.

### 3. Material detail without extra draw calls

Leaf cards, grass tufts and bench cushions use procedural normal detail. The expensive tree-core normal map was rejected because it prevented static material batching and increased the mesh count. Final world normal-map coverage is 23 / 81 materials (28.4%).

### 4. Ground fern asset migration

`Fern 02` from Poly Haven is now a 1K CC0 ground asset:

- 6,232 triangles
- 0.98 MiB runtime GLB
- 3 embedded 1K textures
- Meshopt compressed
- non-shadow-casting to protect the near-field shadow budget

The asset loader now supports incremental fetching with `EXTERNAL_ASSET_IDS` and skips complete cached files.

### 5. Surface-aware spatial audio

Footsteps now use synthesized surface profiles for grass, stone, wood and path. Water has proximity gain and stereo panning. Weather, interaction and mute state remain separately testable.

## Current Budget Evidence

| Metric | Result |
|---|---:|
| Standalone FPS | 59.51 |
| Frame time | 16.80 ms |
| Environment meshes | 308 |
| Transparent meshes | 38 |
| Shadow casters | 217 |
| Triangles | 1,005,089 |
| External CC0 assets | 6 |
| World normal-mapped materials | 23 / 81 |
| World captures | 3840×2160 |
| Home pad leakage | 0 |

## What Is Not Worth Doing Now

- Training a Gaussian Splatting scene for the entire world: sorting, editing, collision proxies and asset tooling are not ready.
- Replacing all trees with 1M–8M-triangle scans: the runtime and memory budgets would break.
- Neural texture compression: no browser texture transcoder or learned-model delivery pipeline is present.
- Full ReSTIR/GI: requires ray tracing and a native renderer; WebGL does not provide the necessary acceleration.
- A neural super-resolution model: dynamic resolution + sharpen is already giving useful control at much lower integration cost.
- Photoreal water with deep refraction/reflection: the transmission pass was measured at roughly 43 FPS and rejected; a stylised layered surface is the correct current trade-off.

## Next Visual Research Bets

1. **Impostor LOD for distant trees and vistas**: highest return on visual density per runtime cost.
2. **One authored hero tree and one authored hero pet**: more value than another hundred procedural props.
3. **Baked local reflection probes at major POIs**: improve water, metal, rock and wood without per-frame tracing.
4. **Three to five near-field fern/shrub variants**: continue CC0 migration selectively, with instancing and a strict triangle budget.
5. **Neural or learned materials only after a native renderer or WebGPU path exists**: not a current WebGL deliverable.
