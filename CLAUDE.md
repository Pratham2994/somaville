# Somaville

A short game about your own body. Five everyday questions: you guess, then look inside a real human figure and see what happens. For curious people with no biology background.

## Commands

- Install: `npm install`
- Run: `npm run dev`, then http://localhost:5173/
- Test: `npm test` (the body model, plain `node --test`)
- Typecheck: `npm run typecheck`
- Build: `npm run build`
- Screenshot with real WebGL: `node scripts/shot.mjs "<url>" shots/<name>.png [waitMs] [w] [h] ["js"]`
- Rebuild the body (rarely needed): see the top of `scripts/anatomy.py`. It needs Blender 5.2 and the BodyParts3D part-of set (`partof_BP3D_4.0_obj_99.zip`, 65 MB).

## Where things live

- `src/sim/`: the body model. Pure TypeScript, time in minutes. `body.ts` state, `step` and the actions, `vitals.ts` turns state into numbers, `flu.ts` the virus.
- `src/stories/`: one file per question: words, guess, moments, and what the grains do. `story.ts` is the shape they share.
- `src/figure/`: `figure.ts` the body (cuts in the skin, paint, blush), `grains.ts` the 100 grains, `studio.ts` light, paper and camera.
- `src/app.ts`: the steps ask, watch, answer, change, keep. `src/app.css`: all styles.
- `src/data/sources.ts`: the sources the stories cite.
- `public/body.glb`: the anatomy, made by `scripts/anatomy.py`.
- `docs/FACTS.md`: every number with its source. `docs/PLAN.md`: product, look, decisions. `docs/archive/`: version 1.

## Project rules

- No medical number or claim enters the game without a row in `docs/FACTS.md`, or a note in `docs/PLAN.md` that it is a game choice.
- The sim never imports from the figure or the stories. A story takes its numbers from the sim, it never invents them.
- One question, one place to look, at most one number on screen. If a change adds a second thing to watch, cut the first.
- The picture must prove the sentence. If a sentence says "liver", the liver is the thing with colour.
- Anatomy units are 10 cm: x to the figure's left, y up, z to the front. The feet are at y -0.78.
- Keep the BodyParts3D credit line in "All questions". The licence needs it.

Read `CONTEXT.md` for where things stand, and `docs/PLAN.md` for the product and decisions.
