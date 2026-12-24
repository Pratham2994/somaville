# Somaville

A living 3D city inside a human body. You drop in coffee, a meal, a run, no sleep or the flu, and watch the body react. For curious people with no biology background.

## Commands

- Install: `npm install`
- Run: `npm run dev` (game at `/`, single-organ harness at `/preview.html?only=heart`)
- Test: `npm test` (the body model, plain `node --test`)
- Typecheck: `npm run typecheck`
- Build: `npm run build`
- Screenshot with real WebGL: `node scripts/shot.mjs "<url>" shots/<name>.png [waitMs] [w] [h] ["js"]`

## Where things live

- `src/sim/`: the body model. Pure TypeScript, no three.js, no DOM. Time is in minutes. `body.ts` holds state, `step` and the actions, `vitals.ts` turns state into what the screen shows, `flu.ts` is the virus model.
- `src/world/`: the three.js city. `stage.ts` renderer, bloom and camera. `layout.ts` organ positions and palette. `buildings.ts` the lit-window towers. `organs/<id>.ts` one district each. `blood.ts` vessels and cells. `shell.ts` the glass body. `index.ts` assembles it.
- `src/data/`: organ text, sources, missions.
- `src/ui/`: HUD, inspector, labels, missions.
- `tests/`: model tests.
- `docs/FACTS.md`: every number the game shows, with its source. `docs/PLAN.md`: product, architecture, decisions. `docs/BRIEF.md`: the build brief used for helper agents.

## Project rules

- No medical number enters the game without a row in `docs/FACTS.md`, or a note in `docs/PLAN.md` that it is a game choice.
- The sim never imports from `src/world` or `src/ui`.
- Organ visuals read `Vitals` only. They never invent their own numbers.
- Keep the whole body under about 120 draw calls (laptop GPUs).

Read `CONTEXT.md` for where things stand, and `docs/PLAN.md` for the product, architecture and decisions.
