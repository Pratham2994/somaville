# Plan

Version 3: free play on one real body. Version 1 (a glowing night city, plan in `docs/archive/PLAN-v1.md`) and version 2 (five guess-the-answer stories, plan in `docs/archive/PLAN-v2.md`) were dropped on 2026-12-25.

## What we learned from the first two

- Version 1 showed everything at once in neon. The owner said: bad taste, nothing clear, the body looks wrong.
- Version 2 had the right body and look, but it was a quiz: guess, press Next, read. The owner said: look yes, idea no, too constrained, the bright colours are too much.
- What the owner loves is their own Sandglass: you hold the material in your hand, real rules decide what happens, and nothing asks you to read first.

## The idea

A man stands in a quiet studio, and you can see inside him. You give him things and watch where they go. Pour a coffee: it runs down the gullet, fills the stomach, colours the gut, turns into grains in the blood, reaches the brain, and ends in the bladder. Nothing tells you what to do. Time is in your hand: hold to let hours or days fly by, or to go back.

For whom: a curious person with no biology background, on a phone or a laptop.

The one thing they must be able to do: put something into him and see what his body does with it.

## Rules of the design

- The body is the interface. What happens must be visible in him before it is written.
- One line of text at a time, only when something real happens, and it goes away by itself.
- Everything runs on one model, so things mix: coffee before sleep, a run after a meal, flu after a bad night.
- Calm paper, natural colours. Only blood is strong. The paper follows the hour of the day.
- Real liquid stands level, sloshes, and mixes its colours.
- A cut opens only where there is something to see: the brain when caffeine arrives, the belly when the bladder is full, a leg and an arm when he runs.

## Architecture

```mermaid
flowchart LR
  player([Player]) -->|pour, run, sleep, flu, time| life[Life: src/play/life.ts]
  life --> sim[Body model: src/sim]
  life -->|snapshots| past[(Up to 3 days to go back)]
  life -->|state each frame| app[src/app.ts]
  app --> figure[Figure: skin, organs, cuts]
  app --> liquid[Liquid: stomach, bladder, streams]
  app --> grains[Grains: caffeine, sugar, food, viruses]
  studio[Studio: light, paper, camera] --- figure
  bp3d[(BodyParts3D anatomy)] -->|scripts/anatomy.py, shrink-glb.mjs| glb[(public/body.glb)] --> figure
```

One body minute passes each real second. Fast forward starts at 25 and doubles every second up to 420. Above 100 he looks after himself: meals at 8, 13 and 19, the toilet, and sleep from 11 pm to 7 am.

## Parts

| Part | What it does | Status |
|---|---|---|
| Body model | Caffeine, sleep, sugar, digestion, heart, lungs, kidneys, flu | done, 15 tests |
| Life | Pouring, colours, events, going back, days alone | done, 7 tests |
| Anatomy | Real organs, vessels and limb muscles in one 3.5 MB file, with baked soft shadows | done |
| Figure | Cuts, breath, heartbeat, blinking, blush, fever, cut liver, glassy stomach | done |
| Liquid | Pour from a cup, level with slosh, drops from kidney to bladder | done |
| Sound | Heartbeat, breath and pouring, made in code, off until asked for | done, not judged by ear |
| Alcohol | Beer: taken up, cleared by the liver at a steady rate, flush, heart, sleep and reactions, and teal grains spread through all his water | done, 9 tests |
| Reactions | Heavy eyes, nodding head, shiver, sweat, knees together, a wet stain | done |
| About | The licence credit and every source, in one quiet panel | done |
| Hosting | GitHub Pages or Cloudflare, needs the owner's yes | todo |

## Decisions

| Date | Decision | Why |
|---|---|---|
| 2026-12-25 | Free play instead of stories | The owner's words. Freedom first, goals only if they are done well. |
| 2026-12-25 | Hold to pour, one tap is one cup | The amount is the player's, and it feels like pouring. |
| 2026-12-25 | The left end of the liver is cut off | It covers the stomach, and the liquid is the thing to see. |
| 2026-12-25 | The bladder is a ball that grows | The scan has it empty and flat. A real one rounds up as it fills. |
| 2026-12-25 | Time can go back | Mistakes cost nothing, so people try more. |
| 2026-12-25 | The face stays whole | An open face with bare eyeballs looked unpleasant. |
| 2026-12-25 | No React | The screen is one 3D scene and a row of buttons. |
| 2026-12-25 | The brain card shows two numbers: how awake he feels and how well he reacts | It is how the player can discover by themselves that coffee does not make a drunk man sober. No text says it. |
| 2026-12-25 | Alcohol is cleared at a steady rate, caffeine by halves | That is how the two really work, and the difference is visible in the liver card. |
| 2026-12-25 | He wets himself at 640 mL instead of holding for ever | A limit with no consequence is not a limit. It is shown calmly, with no joke. |
| 2026-12-25 | A second flu is milder, and the memory fades over months | The body really does remember. It also rewards playing on. |
| 2026-12-25 | Alcohol spreads through all of him, caffeine rides the vessels, and both are drawn into the liver | One is cleared at a fixed pace and the other in proportion. Two swarms side by side are the only way to see that difference with no words. |
| 2026-12-25 | The camera opens on the whole man, then comes in to the trunk by itself | The first picture is a whole person, not a diagram. The move teaches that the camera can move. It gives way to the player for good the moment they drag or zoom. |

## What is simplified (game choices)

- Pouring runs at 85 mL a second and a cup is 240 mL with 95 mg of caffeine, or 26 g of sugar for juice. He stops at 1.5 litres.
- One grain is 1.5 mg of caffeine, 1 g of sugar in the gut, or 2 g of food. The number of viruses follows the logarithm of the real load.
- One grain of alcohol is 0.2 g. Alcohol grains sit in hand-drawn boxes of body water in the trunk, head, neck, legs and arm, not in the vessels, because alcohol goes wherever water goes.
- Ten alcohol grains sit at the liver at any moment, whatever he has drunk, because the liver's pace does not change. The caffeine knot in the same place holds 9% of what is in his blood, because that clearing does follow the amount.
- Grains and streams travel along hand-drawn ways near the real vessels, faster than in life. Heart and breath keep their real pace at any clock speed.
- He can run on the spot for 12 minutes at one hard pace.
- The lungs' outer surface is rebuilt around the real airways and vessels, because the anatomy set has none.
- Limits of the model itself are listed in `docs/archive/PLAN-v1.md` under "What is simplified".
