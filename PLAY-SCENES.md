# Shared Pet Play Scenes

Entry point: `/park`, with the location selector below the scene.

- **Sunny Garden**: a code-generated garden with round-canopy trees, flower beds, paths, a fountain, and wooden benches.
- **Cozy Corner**: a warm code-generated living room with wood flooring, curtains, a sofa, rugs, a floor lamp, and a bookshelf.
- **Lakeside Camp**: an original Three.js camp with trees, distant hills, water, tents, and a small dock.
- **Glasshouse**: an original Three.js conservatory with structural frames, planters, flowers, and tiled ground.
- **Starlit Terrace**: an original Three.js night terrace with a moon, stars, a city silhouette, string lights, benches, and floor lamps.

The scene choice is stored in the current browser. Switching is disabled while a game is active so the activity remains continuous without changing friends, friendship values, or diary flow. Backgrounds render only when the location or viewport changes, avoiding an extra per-frame animation loop.

Both pets remain draggable 3D models and share one background canvas. Ground shadows inside the model canvas are replaced by soft elliptical projections to avoid visible rectangular seams.

Scenes and thumbnails are generated live by Three.js and do not depend on image backgrounds. Shared renderer: `src/components/PlayBackdrop.tsx`. Development gallery: `play-scenes.html` backed by `src/play-scenes.tsx`; it remains available through the Vite dev server but is excluded from the production build.

All five backdrops are code-built 3D scenes. Original source images remain in `public/backgrounds/` but are no longer referenced by the page. The desktop source project and original assets were not modified.
