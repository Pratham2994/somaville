# Plan

Version 2. The first version (a glowing night city inside a glass body) was dropped on 2026-12-25; its plan is in `docs/archive/PLAN-v1.md`.

## Why version 1 failed

- It showed everything at once: 14 organs, 11 numbers, 8 buttons. Nobody could tell where to look.
- The body was a flat outline with a thickness, and the look (dark, neon, glowing) was the usual science-fiction medical screen.
- The player pressed a button and waited while numbers moved. There was no real choice and no reason to care.

## The idea

You make small choices with your body every day and never see what they do. This game shows you.

Each story is one everyday question. You guess first, then you move time with your own hand and look inside a real human body, then you change the choice and see if you can do better. People remember an answer they guessed wrong, so the guess is the heart of the game.

For whom: a curious person with no biology background, on a phone or a laptop, with two minutes to spare.

The one thing they must be able to do: guess, see the true answer happen in the body, and say why in one sentence.

## A story, step by step

1. **Ask.** A question in plain words. The body stands there, closed.
2. **Guess.** One control. No right-or-wrong shame: the guess stays on screen as a mark.
3. **Watch.** The player drags time forward. The body opens only where something happens, and only that organ has colour. One sentence per moment.
4. **Answer.** The truth next to the guess.
5. **Try.** The player changes the choice (when, what, how much) and the result changes at once.
6. **Keep.** One sentence to take away, with its source.

| Story | Question | Guess | Then change |
|---|---|---|---|
| Coffee | You drink a coffee at 4 pm. How much of its caffeine is still in you at 11 pm? | 0 to 100% | The hour of the cup |
| Bus | You sprint for the bus. How much of your blood goes to your muscles? | 0 to 100% | How hard you run |
| Juice | Toast and juice. How long until your blood sugar is back to normal? | 0 to 6 hours | How much fat goes with the same sugar |
| Long day | After how many hours awake do you react like someone who has been drinking? | 6 to 40 hours | Hours awake |
| Flu | You catch the flu now. When do you start to feel it? | Hours | The flu shot, two weeks before |

## The look

One sheet of coloured studio paper, a different strong colour for each story. A real, solid human figure in the same colour as the paper, like an unpainted teaching model. The skin opens like a cut in clay, and the organ inside is the only thing with its own colour. So the eye always knows where to go.

The same 100 grains tell every story: caffeine, drops of blood, sugar, tiredness, viruses. You can follow them and count them.

No panels, no cards, no glow, no dashboard. At most one number on screen.

## Architecture

```mermaid
flowchart LR
  player([Player]) --> story[Story player: ask, guess, watch, answer, try, keep]
  story -->|choice and time| sim[Body model, src/sim]
  sim -->|numbers| story
  story -->|openings, paint, camera| figure[Figure: skin and organs]
  studio[Studio: paper, light, camera] --- figure
  bp3d[(BodyParts3D anatomy)] -->|scripts/anatomy.py| glb[(public/body.glb)] --> figure
  facts[(docs/FACTS.md)] --> story
```

The body model and its tests are kept from version 1. A story runs the model once for each choice and keeps the whole run, so time can be dragged both ways.

## Parts

| Part | What it does | Status |
|---|---|---|
| Body model | Unchanged from version 1, 15 tests | done |
| Anatomy | Real organs in one small file | done |
| Figure and studio | Clay body, openings, paint, light, camera | done |
| Story player | The six steps, the time strip, the guess | done |
| Coffee | First story, sets the standard | done |
| Bus, juice, all-nighter, flu | Same player, own content | done |
| Hosting | GitHub Pages, needs the owner's yes | todo |

## Decisions

| Date | Decision | Why |
|---|---|---|
| 2026-12-25 | Drop the city, the glass body, free play, the missions and the panels | See "Why version 1 failed". |
| 2026-12-25 | Guess before you see | It gives the player a stake, and a wrong guess is what makes the answer stick. |
| 2026-12-25 | Real anatomy from BodyParts3D | The owner said the body looked wrong. It was: it was drawn in code. This is one real man, licence CC BY 4.0 with a credit line. |
| 2026-12-25 | One colour per story, body in the paper's colour | Only the organ that matters stands out. |
| 2026-12-25 | Every plate in the juice story has the same 60 g of sugar | A first version compared a burger with toast. The burger also had more sugar, so the lesson about fat was not fair. |
| 2026-12-25 | No React | The screen is one 3D scene, a few lines of text and one control. |

## What is simplified

- The lungs' outer surface is rebuilt around the real airways and vessels, because the anatomy set has none.
- The way the grains travel is drawn by hand along the big vessels, and they move faster than real blood would on screen. How many there are, and where, comes from the model.
- The drops in the bus story show shares of the flow, not amounts.
- The flu shot in the game works better than a real one. The story says so.
- The body is one man's. Bodies differ.
- Model limits are listed in `docs/archive/PLAN-v1.md` under "What is simplified" and still hold.
