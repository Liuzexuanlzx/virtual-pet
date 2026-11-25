# Contributing

## Repository Language

All repository-facing text must be English:

- source comments;
- documentation;
- UI strings;
- issue and pull-request text;
- commit messages;
- asset notes.

Run `npm run check:english` before committing. CI rejects CJK text.

## Local Setup

```bash
npm ci
npm run dev:world
```

## Required Checks

```bash
npm run check:english
npm run lint
npm run check:data
npm run check:hunger
npm run check:hygiene
npm run check:compression
npm run build
npm run validate:assets
```

Rendering, animation, network, or asset-pipeline changes should also run the relevant smoke tests:

```bash
npm run smoke:world
npm run smoke:character
npm run smoke:resolution
npm run smoke:ws
npm run smoke:load
```

For multiplayer indexing or capacity changes, also run the isolated 192-client lane described in `.github/workflows/ci.yml`.

## Change Design

- Keep changes small enough to review and revert.
- Preserve deterministic world behavior.
- Prefer measured optimization over speculative complexity.
- Document render, memory, network, and animation costs.
- Update visual reference images only when the visual change is intentional.
- Never commit generated logs, temporary browser output, or local environment files.
