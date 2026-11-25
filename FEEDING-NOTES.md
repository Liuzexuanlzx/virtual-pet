# Feeding Animation Release Notes

This is an independent copy based on the desktop `csc4130 2` project. The desktop source project was not modified.

- Select **Feed**, then choose fish, apple, or biscuit.
- The matching colored food appears in the 3D room, approaches the pet, shrinks during eating, and disappears.
- The pet opens and closes its mouth using dedicated mouth and tongue meshes from a GLB asset. The sequence lasts about three seconds and no longer uses a nodding substitute.
- Feeding, resting, and decorating controls are disabled during the sequence to prevent duplicate rewards.
- Completing the sequence increases fullness. Any food can still be selected after the pet is full, replaying the animation. Fullness is capped at 100%. At full fullness, food is labeled **Just for fun**; otherwise it shows the actual gain.
- Narrow screens return to the room view after food selection.
- The latest feeding time is stored locally. After 30 minutes without a completed feeding, the room shows a "hungry" hint and the status copy is updated. The page checks every 15 seconds, and completing any food resets the timer.
- Reduced-motion and quiet modes keep the food and status feedback while suppressing body shaking.
- `public/models/open-mouth/` contains 10 complete open-mouth GLBs that can be imported into external 3D software. Matching `.mouth.glb` files are lightweight web assets that preserve the current pet color and accessories.
- Open-mouth variants use cartoon cavity and tongue meshes; they do not rebind a jaw bone. Mouth opening is a vertical mesh scale. Original model licenses still apply.
- Leaving the Care page cancels an unfinished feeding and does not award fullness.

Build: `node node_modules/typescript/bin/tsc -b && node node_modules/vite/bin/vite.js build`

Preview: `node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 8782`

Mouth gallery: `http://localhost:8782/mouth-gallery.html`

Regenerate assets: first run `node node_modules/esbuild/bin/esbuild src/three/pet.ts --bundle --platform=node --format=esm --packages=external --outfile=scripts/.pet-export.mjs`, then run `node scripts/generate-mouths.mjs`.

Primary edit points: `src/pages/Care.tsx`, `src/components/RoomCanvas.tsx`, `src/three/room.ts`, and `src/three/feeding.ts`.
