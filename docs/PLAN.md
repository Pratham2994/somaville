# Plan

## Product

Somaville is a browser game. The player looks at a glass human body at night. Inside, every organ is a small city district with lit windows, and blood is the traffic. The player pokes the body with a coffee, a meal, a run, no sleep or the flu, then watches what happens and why.

It is for curious people with no biology background. The one thing they must do is cause something and understand the reaction. Learning comes from live numbers, a "did you know" fact per organ (each with a source), a "what is simplified" note, and six short missions with a report at the end.

First version is done when: the 14 districts render and move with the model, the six missions can be completed, every organ has a source-backed fact, and it holds 50 fps or better on a laptop GPU.

## Architecture

```mermaid
flowchart LR
  user([Player]) --> ui[UI: HUD, inspector, missions]
  ui -->|actions| sim[Body model]
  sim -->|vitals| ui
  sim -->|vitals| world[3D city]
  world -->|picks| ui
  facts[(docs/FACTS.md and src/data)] --> ui
  subgraph world3d[3D city]
    stage[Stage: renderer, bloom, camera]
    organs[14 districts]
    blood[Vessels and cells]
    shell[Glass body]
  end
  world --- world3d
```

The model steps in minutes of body time. The screen runs at real time; the player picks how many body minutes pass per real second (pause, 1 min/s, 10 min/s, 1 hr/s, 1 day/s). The heart and breath on screen keep real-time rhythm at any speed.

## Parts

| Part | What it does | Status |
|---|---|---|
| Body model | Caffeine, sleep pressure, glucose and insulin, digestion, heart and blood flow, lungs, temperature, kidneys and bladder, flu and vaccine | done, 15 tests |
| Stage | Renderer, bloom, orbit camera, sky and floor | done |
| Districts | Brain, lungs, heart, liver, stomach, pancreas, gut, colon, kidneys, bladder, muscle, marrow and frame, immune | done |
| Blood network | Vessels to every organ, flow shared by real organ blood share, caffeine motes | done |
| Glass body and assembly | Shell, picking, focus camera, label anchors | done |
| Mouthful | Coffee, water and meals are seen going down; the first coffee is followed by the camera to the brain | done |
| UI and missions | HUD, inspector, labels, six missions, reports, step-by-step reveal, change flashes, phone layout | done |
| Sound | Quiet heartbeat | done, unchecked by ear |
| Hosting | GitHub Pages | todo |

## Decisions

| Date | Decision | Why |
|---|---|---|
| 2026-12-24 | Name: Somaville | "Soma" is Greek for body. A repo search found no clash. |
| 2026-12-24 | Style: glowing night city inside a glass body, amber windows, coral arteries, teal veins | Most beautiful and most readable. A flat poster look was less deep, textbook realism was less fun. |
| 2026-12-24 | three.js with TypeScript and Vite, no other runtime dependency | Runs in any browser, no install, small. |
| 2026-12-24 | The model is plain TypeScript with no rendering, tested with node | Numbers can be checked without a GPU. |
| 2026-12-24 | Organ blood shares use the OpenStax rest, mild and maximal exercise table | A real source for the "blood moves to muscle" lesson. |
| 2026-12-24 | Flu uses the Baccam target-cell-limited model with its average fit values, plus a game starting dose and eclipse rate | Symptoms then start about 2 days after exposure, as CDC says. |
| 2026-12-24 | "Feels awake" and "Actually performing" are shown as two bars | It is the clearest honest way to show that caffeine hides tiredness. Both are game formulas. |
| 2026-12-24 | Mission 1 starts with tiredness at 0.45 (a short night) | One 5-hour night gives about 0.2 in the model; 0.45 makes the gap between feeling awake and performing visible. A game choice. |
| 2026-12-24 | Brain blood flow is held at 750 mL/min and the other organs share the rest | The textbook table says brain supply does not change in exercise. |
| 2026-12-24 | Free play starts with 5 labels, the rest show on hover or with the Labels button | 14 labels made it look like an anatomy chart. |
| 2026-12-24 | Resting districts glow less (bloom 0.5 from afar) | Brightness should mean that a district reacts. |
| 2026-12-24 | The alcohol comparison shows only between 17 and 24 hours awake | Those are the two published points. |
| 2026-12-24 | The "brain uses 20 percent of energy" claim is not used | Its evidence is challenged (Herculano-Houzel 2012). |
| 2026-12-24 | Heart output per day is derived from cardiac output (about 7,500 L), not the 14,000 L in one textbook page | The textbook figure does not match its own cardiac output. |

## What is simplified

- Caffeine: one dose size (95 mg), effect from a single half-effect point (150 mg in the body).
- Sleep: two-process model with the published time constants; real sleep has stages and individual differences.
- Glucose: one tuned loop. Peaks (about 130 mg/dL, 35 to 85 min) sit inside the published ranges, not fitted to a person.
- Flu: a viral dose and eclipse rate chosen for the right clock. Vaccine strength is higher than real life to show the idea.
- Blood flow: shares from a textbook table for a young healthy person, interpolated by exercise level.
- The coffee mouthful takes 8 seconds to reach the brain. In a real body it takes many minutes. The way is real: stomach, gut, portal vein, liver, right heart, lungs, left heart, neck artery. A game choice, so the player sees cause and effect.
- Everything visual (towers, windows, cargo) is a metaphor and not to scale.
