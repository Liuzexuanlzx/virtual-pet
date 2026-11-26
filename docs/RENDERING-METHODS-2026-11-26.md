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

### 6. Hero-tree impostor LOD

The three authored `Island Tree 02` placements now switch from a 57,151-triangle mesh to a camera-facing four-view impostor beyond 24 m. The impostor is a single alpha-tested quad backed by a generated 1024x256 RGBA atlas (377 KiB), so it avoids transparent sorting and does not cast shadows. Detail quality keeps the previous 48 m authored-mesh range, and a missing or failed atlas request leaves the procedural tree fallback visible. `smoke:world` verifies high, mid, distant and forced-fallback states; the same-run performance smoke measured 60.07 FPS, 16.65 ms mean and 18.6 / 24.3 ms p95 / p99.

## Current Budget Evidence

| Metric | Result |
|---|---:|
| Standalone FPS | 60.07 |
| Frame time | 16.65 ms |
| Environment meshes | 311 |
| Transparent meshes | 38 |
| Shadow casters | 217 |
| Triangles | 1,005,095 |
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

## 2026 Research Sweep Additions

A broader search across 2025–2026 proceedings and preprints found a more active Gaussian/LOD line than the first pass. The practical conclusion remains the same, but one experiment is now worth scheduling.

### New papers worth tracking

| Work | Venue / signal | Relevant idea | Revised decision |
|---|---|---|---|
| [Octree-GS](https://doi.org/10.1109/TPAMI.2025.3568201) | TPAMI 2025 | Octree-structured Gaussian LOD for consistent real-time rendering | Supports hierarchical LOD; not a direct replacement for meshes |
| [A LoD of Gaussians](https://doi.org/10.1145/3799902.3811076) | SIGGRAPH 2026 | Out-of-core training/rendering for ultra-large Gaussian scenes | Future background streaming reference |
| [Budgeted-GS](https://doi.org/10.48550/arXiv.2610.03162) | 2026 preprint | Factored LOD for real-time large-scale Gaussian scenes | Useful for a bounded background prototype |
| [Mobile-GS](https://doi.org/10.48550/arXiv.2603.11531) | ICLR 2026 | Real-time Gaussian rendering for mobile devices | Makes mobile 3DGS worth measuring, not assuming |
| [Matryoshka Gaussian Splatting](https://doi.org/10.1007/978-3-032-36984-0_18) | 2026 proceedings | Compact multi-scale Gaussian representation | Compression/LOD reference |
| [HiGS](https://doi.org/10.48550/arXiv.2606.00352) | 2026 preprint | Hierarchical rendering architecture for real-time 3DGS | Reinforces cluster/LOD direction |
| [WebSplatter](https://doi.org/10.5281/zenodo.21798976) | 2026 preprint | In-browser Gaussian rendering across devices via WebGPU | Optional background lab candidate |
| [Vertex Features for Neural Global Illumination](https://doi.org/10.1145/3757377.3763826) | SIGGRAPH Asia 2025 | Neural lighting signals attached to mesh vertices | Research reference; baked probes remain cheaper |
| [Real-Time Neural Hair G-Buffer Anti-Aliasing](https://doi.org/10.1145/3829340.3842162) | SIGGRAPH Asia 2026 | Learned representation for hair rendering | Not applicable to current stylised fur |
| [Gabor Fields](https://doi.org/10.1145/3811369) | ACM TOG 2026 | Orientation-selective LOD for volumetric rendering | Not applicable to current mesh environment |
| [Neural Harmonic Textures](https://doi.org/10.1007/978-3-032-37032-7_18) | 2026 proceedings | Compact primitive-based neural texture representation | Future offline material distillation |
| [Neural Texture Compression using Hypernetworks](https://doi.org/10.48550/arXiv.2606.26913) | 2026 preprint | Small neural texture codecs | Future texture pipeline experiment |
| [Six Ways to Draw Vangers with WebGPU](https://doi.org/10.48550/arXiv.2608.17390) | 2026 preprint | Editable multi-layer height-field rendering | Terrain research only |
| [Efficient Parsing and Rendering of Large-Scale Terrain Data Based on WebGPU](https://doi.org/10.1145/3844212.3844228) | 2026 conference | WebGPU terrain data parsing and rendering | Future large-world WebGPU path |
| [UNIC: Neural Garment Deformation Field](https://doi.org/10.48550/arXiv.2603.25580) | 2026 preprint | Neural garment deformation for real-time clothed animation | Future avatar research |
| [PhysSkin++](https://doi.org/10.48550/arXiv.2603.23194) | 2026 preprint | Self-supervised neural skinning for interactive physics | Research reference, not a default rig replacement |

### Open-source projects reviewed

| Project | License | Use in this project | Decision |
|---|---|---|---|
| [GaussianSplats3D](https://github.com/mkkellogg/GaussianSplats3D) | MIT | Three.js WebGL Gaussian renderer | Background-only experiment candidate |
| [Gaussian-Splat-Lite](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite) | Apache-2.0 | WebGL2/WebGPU, streamable RAD/SOG/LCC2 LOD | Strongest 3DGS experiment candidate |
| [web-splat](https://github.com/KeKsBoTer/web-splat) | Apache-2.0 | Rust/WGPU browser splat renderer | Research reference; not a drop-in |
| [pmndrs/drei](https://github.com/pmndrs/drei) | MIT | Detailed LOD, Instances, Environment, Bvh patterns | Borrow patterns, do not migrate architecture |
| [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | MIT | Accelerated ray/BVH queries | Candidate for precise camera/prop queries |
| [gltf-transform](https://github.com/donmccurdy/glTF-Transform) | MIT | Mesh optimization, texture transforms | Already aligned with the pipeline |
| [meshoptimizer](https://github.com/zeux/meshoptimizer) | MIT | Mesh compression and simplification | Already in the pipeline |
| [KTX-Software](https://github.com/KhronosGroup/KTX-Software) | Apache-2.0 | KTX2/Basis texture toolchain | Add a measured texture experiment |

Do not use repositories without a clear license, even if their screenshots look better.

## Revised 3DGS Position

The project should run:

1. A time-boxed, isolated **background-only 3DGS lab**.
2. Use `Gaussian-Splat-Lite` or `GaussianSplats3D`, not a full renderer replacement.
3. Load one fixed distant scene, not interactive characters or props.
4. Keep the current WebGL mesh scene as the default.
5. Expose the splat scene only as an optional Detail-mode experiment.
6. Reject it if it cannot maintain the current low-end device class, fallback path and load-time budget.

The likely best outcome is not “replace the world with 3DGS”; it is “use one baked splat vista as a beautiful static background behind the editable mesh world”.
