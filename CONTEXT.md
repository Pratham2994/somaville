# Context

Where things stand, for the next session on any account or device. Rewrite the parts that change; do not append a diary. History lives in git.

Last updated: 2026-12-25, during the night of the version 3 build.

## Start here (new account or device)

1. `git clone https://github.com/Pratham2994/somaville.git`, then `npm install`, then `npm run dev` and open http://localhost:5173/.
2. Read `CLAUDE.md` (commands, rules), then `docs/PLAN.md` (the idea, the rules of the design, the decisions), then `docs/FACTS.md` (every number with its source).
3. Checks that must stay green: `npm run typecheck`, `npm test` (42 tests), `npm run build`.

## What this is now

Free play on one real human body. A man stands in a quiet paper studio with his body cut open. You hold a button to pour water, coffee, juice or beer into him, give him a meal, make him run or sleep, give him flu, and hold the arrows at the top left to make time fly or run backwards. You drag to turn him, use the wheel to come closer, and tap an organ to read one live line about it. There are no goals and almost no interface.

Everything runs on one body model, so things mix: coffee before sleep, beer with a meal, a run after juice, flu after a bad night.

## How it got here

Version 1 was a glowing neon city inside a glass body. The owner rejected it: bad taste, nothing clear, the body looked wrong. Version 2 kept the real body and the calm look but made it a quiz with five questions. The owner rejected that too: "look yes, idea no", too constrained. Version 3 is free play, close in spirit to the owner's own Sandglass project. Both old plans are in `docs/archive/`.

## Now

- Five things to pour or give, each with real numbers, plus run, sleep, flu and the toilet.
- He reacts in his body: heavy eyes and a nodding head when tired, wide eyes after coffee, shut eyes asleep, shivering and sweating with fever, knees together with a full bladder, and he wets himself at 640 mL.
- The brain card shows two numbers, how awake he feels and how well he reacts, so the player can discover by playing that coffee does not make a drunk man sober.
- Real liquid: it pours down the gullet, splashes into the stomach, stands and sloshes, colours the gut, and drips to the bladder through the ureters.
- A real studio: a paper cove, four lamps, a soft shadow at his feet, and light that follows the hour of the day.
- The inside is lit through the cut and almost nowhere else, so a thing deep in him is darker than a thing at the rim. That, and not a cast shadow, is what gives the cavity depth. Every lamp stands in front of him, so an organ's shadow would always fall behind what you can see.
- He moves when something happens to him. He lifts his chin and turns his head toward the glass to drink, and turns away when he will take no more. He jogs on the spot when he runs, and the jog stops completely under `prefers-reduced-motion`.
- The camera opens on the whole man, holds, then comes in to his trunk by itself. It gives way to the player for good the moment they drag or zoom.
- Coffee and sugar ride the vessels as grains. Alcohol does not: it sits spread through all of his water, head to calf, and drains at the liver at a pace that never changes while the caffeine knot beside it shrinks with the pile.
- The required BodyParts3D credit and every source sit in one About panel, with a note that the anatomy was changed, which CC BY 4.0 asks for.

## What a fresh critic said, playing it cold

A subagent that had not built it played it as a picky first-time player on 2026-12-25. Its findings that are already fixed are in git. These are the ones left, worst first. They are worth more than any plan in this file.

- He never moves. PART OF THIS IS NOW FIXED: he lifts his chin and turns his head to drink, and he jogs on the spot when he runs. He still sleeps bolt upright with his eyes shut, which reads as a corpse, and there is still no hand on the glass. See "Known gaps" for what the jog cost.
- The face is the least real thing in a game about a real body: a bald dummy with a faint smirk, painted eyes, no ears, and a melted nose in profile. It is the first thing a player sees.
- Nothing accumulates, so there is no reason to come back. A session is: pour, read one line, fast forward, leave. The model underneath carries glucose, insulin, glycogen, lactate, blood alcohol, sleep pressure, bladder volume and core temperature, and a player sees almost none of it.
- The muscle windows in the arm and legs read as flayed red patches with hard outlines, not as muscle. They are asymmetric, on one arm and one leg.
- Grains read as confetti sitting on top of organs, not as things inside anything. The stomach reads as laboratory glassware with a hard specular dot.
- Turning is clamped to about 66 degrees each way, so a player can never walk round him. In a sandbox that is the wrong kind of wall.
- Zoom ignores the pointer, so it comes in on his hip. About twelve wheel clicks bury the camera inside blank thigh skin, and there is no way to reset the view.
- Flu does almost nothing on a human timescale, and the line says "let some days pass", which asks a player to hold a button on faith.
- Sound is off by default and the only sign of it is a small crossed-out speaker in a corner, so none of the sound work is ever heard.
- His hands poke through the button bar in every desktop shot. The mobile framing is better than the desktop one.

It also praised three things, so nobody should break them: the organ cards are the best writing in the project, the second tap going one organ deeper is a genuinely good idea, and coffee reaching the brain while the skull opens is the one moment that makes a player want to try something else.

## Known gaps

- The owner has seen the body and the look and likes them. They have NOT yet seen the free play of version 3. Their judgement decides what comes next.
- Not checked: a real phone, Safari, Firefox, a weak GPU, sound by ear, a screen reader.
- No hand holds the glass. His arms hang at his sides while a glass floats at his mouth. It is the biggest thing left in the drink, and it needs an arm rig, which the run wants as well.
- The jog is a heel kick, not a knee lift, so it reads from the side and only moderately from the front. Every place a limb would bend is occupied by a cut window, and a window stretched across a fold smears. The knee is the one fold that fits. A real hip swing needs skinning weights on the mesh, or the thigh window moved.
- The jog bounce is held to 0.08 units because the whole-man shot leaves only about 8 px over his head at 1440x900. A real jog bounce needs `PORTRAIT.far` about 3% wider.
- Sweat and grains do not know about the jog, because `figure.posed()` mirrors only the head and the shiver. During a run a sweat drop can sit a little off the skin. Mirroring the jog masks in TypeScript means a second copy of every number that can drift out of step with the shader, which is a bad trade unless the numbers live in one place and are interpolated into the GLSL the way `NECK` already is.
- The lungs still read as smooth wax. The honest cure is the lobar fissures, and nobody has wanted to guess where they sit on this mesh. The lobes do exist as separate hulls in `scripts/anatomy.py`, so the data is there.
- The cut in the top of his head is lit now, but it still reads as a bowl sawn off the skull.
- Grains do not take the inside light, so a grain deep in the pelvis is as bright as one at the rim. `shaders.ts` exports `INSIDE_LIGHT` if that is wanted. It is a taste call: they are markers, not matter.
- The caffeine half-life does not read from watching the swarm. At a 5 hour half-life the first hour loses 21 grains and the fourth loses 17, which no one sees. What does read is that the alcohol is gone while the coffee is still there.
- Beer carries no sugar in the model, and alcohol does not block the liver's sugar making. Both are marked as game choices.
- The name Somaville means "body town", but the town is gone.

## Next

1. **Give a player more to do. This is the owner's verdict on the free play, given on 25 December after seeing it run: "it's good, just feels like there's a lot less to do."** The look and the idea are approved. What is thin is the number of things worth trying and what they lead to. The model knows far more than the screen lets you touch: a hot or cold room, salt, a scare, a flu shot, a sprint instead of a jog, standing up fast. More than that, nothing you do leaves a mark, so there is no way to set two things against each other and watch them fight, which is the whole pleasure the owner asked for. Read the body's state in `src/sim/body.ts` and count how much of it a player can never reach. Start there, not with new buttons.
2. Give him arms that reach. A hand on the glass and a real arm swing are the same piece of work, and both the drink and the run are waiting on it. The mesh has no skinning weights, so this is the decision: weight the arm in `scripts/anatomy.py`, or keep bending it in the shader and move the cut windows out of the folds.
3. Try it on a real phone.
4. Ask the owner about hosting it publicly and about the name.

## How the night of the 25th was built (reuse it)

The lead (a weaker model) wrote the briefs and checked the work; every piece of code was written by Opus 5.6 subagents at medium effort, each owning its own files so they never clashed: the play layer and reactions, the liquid and particles, the face, alcohol in the model, the studio light, and the inside of the body. Each brief said "you are the better engineer here, override my design where you see better, and say so in your report". Each agent verified its own work by driving the real page with Playwright and reading its own pictures. That worked well: most of them found the real cause of a problem the lead had mis-stated. Two examples worth keeping. The pale wall inside the cut was blamed on the cavity lining and on the light level; it was his own skin, because the cut only removes what lies in front of a plane, so the far wall of his chest survived and you were looking at the outside of it through the hole. Organ shadows were asked for twice and are worthless here, because every lamp stands in front of him. The lead's own job is to look at the real page with its own eyes afterwards and say what it sees, not to trust the report.

## Owner preferences (their global rules, in case this account does not have them)

- Replies: ASD-STE100 Simplified Technical English, short sentences, answer first, numbered steps, never drop "not" or "only", no em dashes anywhere (chat, code, docs, commits).
- Commits: subject one short imperative sentence under about 60 characters, body at most one or two short sentences, no bullet lists, no emojis. No AI credit line in commits or PR text.
- Never force-push, delete branches or rewrite pushed history. Never commit secrets.
- No time or effort estimates (say small, medium or large). Do the whole task.
- Code: lean, readable, comments only to say why, files under 800 lines, run typecheck and the real tests before saying done.
- When they reject something, question the idea first. Do not polish it.

## Open questions

- Host the game publicly? (needs the owner's yes)
- Keep the name Somaville?
