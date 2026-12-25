# Context

Where things stand, for the next session on any account or device. Rewrite the parts that change; do not append a diary. History lives in git.

Last updated: 2026-12-25, during the night of the version 3 build.

## Start here (new account or device)

1. `git clone https://github.com/Pratham2994/somaville.git`, then `npm install`, then `npm run dev` and open http://localhost:5173/.
2. Read `CLAUDE.md` (commands, rules), then `docs/PLAN.md` (the idea, the rules of the design, the decisions), then `docs/FACTS.md` (every number with its source).
3. Checks that must stay green: `npm run typecheck`, `npm test` (38 tests), `npm run build`.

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
- The required BodyParts3D credit and every source sit in one About panel.

## Known gaps

- The owner has seen the body and the look and likes them. They have NOT yet seen the free play of version 3. Their judgement decides what comes next.
- Not checked: a real phone, Safari, Firefox, a weak GPU, sound by ear, a screen reader.
- Alcohol has no grains in the blood, so it shows only as the flush and the amber liquid.
- Beer carries no sugar in the model, and alcohol does not block the liver's sugar making. Both are marked as game choices.
- The name Somaville means "body town", but the town is gone.

## Next

1. Get the owner's view of the free play and act on it.
2. Try it on a real phone.
3. More things that mix well: a hot day, salt, a scare, a flu shot (the model already has vaccination).
4. Ask the owner about hosting it publicly and about the name.

## How the night of the 25th was built (reuse it)

The lead (a weaker model) wrote the briefs and checked the work; every piece of code was written by Opus 5.6 subagents at medium effort, each owning its own files so they never clashed: the play layer and reactions, the liquid and particles, the face, alcohol in the model, the studio light, and the inside of the body. Each brief said "you are the better engineer here, override my design where you see better, and say so in your report". Each agent verified its own work by driving the real page with Playwright and reading its own pictures. That worked well: three of the six found the real cause of a problem the lead had mis-stated.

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
