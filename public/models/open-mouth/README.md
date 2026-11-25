# Momo Open-Mouth Models

The deployed application ships only the lightweight `name.mouth.glb` runtime assets. Complete open-mouth exports can be generated locally when external-software files are needed.

Run `MOUTH_FULL_EXPORT=1 npm run assets:mouths` to create complete models for Figma-compatible 3D plugins, Blender, or other glTF viewers. All complete exports use Y-up and are grounded. Wisp faces -X; the other variants face +Z.

The matching `name.mouth.glb` files contain only the mouth cavity and tongue for lightweight web loading. The app attaches them to the current pet while preserving color, size, and accessories. Mouth opening is implemented by scaling the mesh vertically. This is not jaw-bone animation and does not remesh the original head topology.

The complete variants add a mouth cavity and tongue to the original assets; the original model licenses still apply. Keep `downloaded-assets-credits.txt`, `bitsy.LICENSE.txt`, and `chubby_cat.LICENSE.txt` from the parent directory when redistributing or reusing these files.

Generation entry point: `scripts/generate-mouths.mjs` at the project root. Mouth position and scale are configured per character.
