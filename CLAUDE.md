# Somaville

Free play on a real human body. You pour coffee, water or juice into a man whose body is open, and watch where it goes. For curious people with no biology background.

## Commands

- Install: `npm install`
- Run: `npm run dev`, then http://localhost:5173/
- Test: `npm test` (the body model, plain `node --test`)
- Typecheck: `npm run typecheck`
- Build: `npm run build`
- Screenshot with real WebGL: `node scripts/shot.mjs "<url>" shots/<name>.png [waitMs] [w] [h] ["js"]`
- Drive every action and check for errors: `node scripts/tour.mjs` (needs `npm run dev` running; writes `shots/tour/`, prints fps and page errors)
- Rebuild the body (rarely needed): see the top of `scripts/anatomy.py`, then `node scripts/shrink-glb.mjs public/body.glb`. It needs Blender 5.2 and two BodyParts3D sets.

## Where things live

- `src/sim/`: the body model. Pure TypeScript, time in minutes. `body.ts` state, `step` and the actions, `vitals.ts` turns state into numbers, `flu.ts` the virus.
- `src/play/`: `life.ts` pouring, events, going back in time. `organs.ts` what an organ says when you tap it. `sound.ts` the sounds.
- `src/figure/`: `figure.ts` the body (cuts, colours, breath, pulse), `liquid.ts` pools and streams, `grains.ts` things that travel, `studio.ts` light and paper.
- `src/app.ts`: puts it together: camera, touch, buttons, the frame. `src/app.css`: all styles.
- `public/body.glb`: the anatomy.
- `tests/`: the model and the life rules.
- `docs/FACTS.md`: every number with its source. `docs/PLAN.md`: idea, rules of the design, decisions. `docs/archive/`: versions 1 and 2.

## Project rules

- No medical number or claim enters the game without a row in `docs/FACTS.md`, or a note in `docs/PLAN.md` that it is a game choice.
- The sim never imports from the figure or from play. The picture takes its numbers from the sim, it never invents them.
- Show it in the body first. Words come second, one line at a time.
- Anatomy units are 10 cm: x to the figure's left, y up, z to the front. The feet are at y -0.78.
- three.js shares programs between materials with the same patch text. Give each patched material its own `customProgramCacheKey`.
- The BodyParts3D credit line must stay visible in the game. The licence needs it.

Read `CONTEXT.md` for where things stand, and `docs/PLAN.md` for the product and decisions.
