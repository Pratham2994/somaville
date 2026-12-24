# Build brief for helper agents

Somaville is a browser game: a living 3D city inside a human body. Stack: three.js 0.188, TypeScript, Vite, in `D:\Code\somaville` (Windows). The owner wants something stunning, accurate, educational and fun. Make it better than asked where you can, inside your own files.

## Read first

- `docs/FACTS.md`: verified numbers. Never invent medical numbers. If you need one that is not there, say so in your report.
- `src/sim/body.ts`, `src/sim/vitals.ts`: the body model. The `Vitals` fields are what visuals read. Actions: `drinkCoffee`, `drinkWater`, `eat`, `startRun`, `goToSleep`, `wake`, `useRestroom`, `catchFlu`, `vaccinate`.
- `src/world/layout.ts`: organ positions in body units, palette, body outline, heart ports.
- `src/world/api.ts`: `OrganView`, `World`. `src/world/rhythm.ts`: shared heartbeat (`pulse()`, `beat()`) and breath (`breath()`).
- `src/world/buildings.ts`: `City`, instanced towers with a lit-window shader. `src/world/glass.ts`: fresnel glass. `src/world/stage.ts`: renderer, bloom, camera.

## Visual direction

A night city inside a glass body. Dark ink-teal world, warm amber windows, arteries coral `#ff6a55`, veins cool `#38b6d6`, each organ a district with its own tint (`PALETTE.tint`). Stylized low-poly with bold silhouettes, glow from emissive values above 1.0 (bloom threshold is about 0.78) and fresnel glass. Not realistic anatomy and not neon purple cyberpunk.

At full-body view every organ must be recognisable from its silhouette and glow. Zoomed in it must reward a close look: tiny buildings, pipes, moving parts. Everything that moves is driven by real `Vitals` values. Keep GPU cost low (Intel laptop GPU): under about 120 draw calls for the whole body, instanced meshes, no per-frame allocations, no real-time shadows.

## Rules from the owner

- Lean, readable TypeScript. No new dependencies. Short concrete names, no `Manager`, `Helper`, `Utils`.
- Comments only to say why. No banner comments, no filename headers, no comments that repeat the code.
- No emojis. Never use em dashes anywhere (code, comments, UI text, docs). Use a comma, colon, period or parentheses.
- Plain UI text: short sentences, simple words, a curious teenager must understand it.
- Files under 800 lines. Strict TypeScript: `npx tsc --noEmit` must pass for your files. Ignore errors that come only from files other agents own and have not finished.
- Do not run `git commit` or `git push`, do not install packages, do not edit files you do not own.

## Checking your work

The dev server already runs at http://localhost:5173. Do not start another.

- `node scripts/shot.mjs "<url>" shots/<name>.png [waitMs] [w] [h] ["js"]` takes a screenshot with real WebGL, prints fps and console errors. Open the PNG with the Read tool and judge it honestly: is it beautiful and legible? Use about 900x700 to keep it cheap.
- `/preview.html?only=<organId>` shows one organ with the real stage, bloom and a camera focused on it. `?all=1` shows everything present. `&hour=3` sets the clock. `&speed=10` runs the body faster.
- `window.preview.body` and `window.preview.sim` let the `js` argument trigger actions, for example `window.preview.sim.startRun(window.preview.body, 5)`.
- Iterate at least three times on how it looks before you report.

## Owners

- world-core: `src/world/shell.ts`, `src/world/index.ts`
- organs-a: `src/world/organs/{brain,lungs,heart,immune,marrow}.ts`
- organs-b: `src/world/organs/{liver,stomach,pancreas,gut,colon,kidneys,bladder,muscle}.ts`
- blood: `src/world/blood.ts`
- ui: `src/data/*`, `src/ui/*`, `src/style.css`, `index.html`, `src/main.ts`
- lead: `src/sim`, `layout.ts`, `api.ts`, `rhythm.ts`, `buildings.ts`, `glass.ts`, `stage.ts`, `src/dev`, `docs`, tests

If you need a change in a file you do not own, say so in your report. Small private helpers inside your own files are fine.

## Organ file contract

`src/world/organs/<id>.ts` exports `export const create: OrganFactory = () => OrganView`. Build geometry in body coordinates (the group stays at the origin; use `SPOTS[id].pos`). A `City` mesh uses organ-local coordinates for its `inside` test, so set `city.mesh.position` to the organ centre. Add every `City` mesh and glass mesh you want clickable to `pickables`. Call `city.tick(time)` and `city.setActivity(0..1)` each frame.

## Report

Under 200 words: files written, what moves with which Vitals field, how you verified (screens, fps), anything you could not do, and any number you needed that is not in `docs/FACTS.md`.
