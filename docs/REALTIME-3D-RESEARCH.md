# Real-time 3D Research Notes

This note records the external references used for the character and rendering
refinement pass. The goal is to separate production-inspired techniques from
claims the project cannot yet support.

## Sources

### Character deformation

- [Khronos glTF 2.0 — Skins](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#skins)
  - Skinning is linear-blend skinning over a joint hierarchy.
  - `JOINTS_0` and `WEIGHTS_0` describe vertex influence.
  - Joint index order must match inverse bind matrices.
- [Blender Manual — Skinning](https://docs.blender.org/manual/en/latest/animation/armatures/skinning/index.html)
  - Transforming child mesh objects is not the same as deforming a skinned mesh.
  - Armature deformation is the path that actually changes vertex positions.
- [Blender Manual — Armature Deform Parent](https://docs.blender.org/manual/en/latest/animation/armatures/skinning/parenting.html)
  - Automatic/envelope weights can produce incorrect joint influences and need
    manual correction around shoulders, elbows, hips and knees.
- [Unity Manual — Skinned Mesh Renderer](https://docs.unity3d.com/Manual/class-SkinnedMeshRenderer.html)
  - More bone influences improve deformation quality but cost performance.
  - Import-time influence limits are preferable to expensive runtime changes.
  - Off-screen skinned meshes should not be unnecessarily recalculated.

### LOD and runtime cost

- [Unity Manual — Introduction to LOD](https://docs.unity3d.com/Manual/LevelOfDetail.html)
  - LOD reduces triangle count, material count and renderer count as screen size
    decreases.
  - Cross-fading avoids abrupt LOD transitions.
- [Unity Manual — Dynamic Resolution](https://docs.unity3d.com/Manual/DynamicResolution.html)
  - Resolution should scale down when frame rate falls.
- [MDN — WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices)
  - Batch draw calls and atlases.
  - Avoid synchronous GPU readbacks on the main thread.
  - High-DPI canvas sizing and device-pixel sizing need explicit handling.

### Environment construction

- [The Level Design Book — Modular kit design](https://book.leveldesignbook.com/process/blockout/metrics/modular)
  - Metrics, footprints, loopback, stack and gap tests matter more than simply
    reusing meshes.
  - Art variants and texture variation are expected parts of a modular kit.
- [80 Level — Making a Modular Scene Less Repetitive](https://80.lv/articles/concrete-evergreen-making-a-modular-scene-less-repetitive/)
  - Keep scale variation in a small, believable range.
  - Place vegetation according to physical logic.
  - Use material transitions, decals and focal contrast to break repetition.
  - Leave visual resting areas instead of filling every area with detail.

## Decisions applied to this project

1. Player visuals use a continuous core skin and continuous per-arm skins.
2. Arms use an overlapping shoulder-ball joint rather than one voxel membrane
   stretched across the torso and arm.
3. Clothing overlaps body skin at shoulders, wrists, hips and ankles.
4. Skin weights use at most four influences per vertex.
5. The GLB validator reads binary accessors and verifies normalized weight sums
   and legal joint indices.
6. The procedural fallback avatar must be hidden whenever an animated GLB is
   active. Automated tests assert this in first- and third-person modes.
7. Rendering uses a high-DPI ceiling with adaptive resolution. Gameplay updates
   remain frame-based and do not wait for a quality-level transition.
8. Character silhouettes and poses have deterministic visual-regression captures.
9. Random environmental variation remains deterministic so all clients see the
   same shared world.

## Remaining limitations

- The characters are still procedurally modeled, not hand-sculpted production art.
- There is no production facial shape-key set, cloth simulation or hand-authored
  locomotion.
- There is no full IK/foot-locking system.
- The visual regression catches major regressions but does not prove commercial
  animation quality.
