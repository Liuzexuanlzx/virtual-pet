# Rest and Wake-Up Behavior

After selecting **Take a quiet rest**, each pet transitions from its current pose to a species-appropriate side-lying or crouched pose. Room lighting drops to 22% with a subtle night overlay and sleep indicators. Wake-up controls appear both inside the room and in the side panel. Waking restores standing posture, lighting, and controls. The chubby-cat cushion stays flat.

Sleep state is stored in the existing local state and survives refresh and room navigation. Feeding, decorating, and jump interactions are disabled while sleeping. Waking grants 20 energy once, capped at 100%. Reduced-motion mode switches pose and lighting immediately.

The animation uses pose transforms and species-specific tilt and compression values rather than a new skeletal clip. The transformed bounding box compensates vertical placement so the model cannot sink through the floor.

Validation: the build passed; 240 floor-clearance checks were performed across 10 exported pet models, 3 size levels, and 8 transition samples. Browser checks covered rest, refresh persistence, both wake-up entry points, restored lighting and decoration controls, energy increasing from 75% to 95%, and the 100% cap.

Geometry validation: first run `node node_modules/esbuild/bin/esbuild src/three/rest.ts --bundle --platform=node --format=esm --packages=external --outfile=scripts/.rest-export.mjs`, then run `node scripts/check-rest.mjs`.

Primary files: `src/three/rest.ts`, `src/three/room.ts`, `src/components/RoomCanvas.tsx`, and `src/pages/Care.tsx`.
