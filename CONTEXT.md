# Context

Where things stand, for the next session on any account or device. Rewrite the parts that change; do not append a diary. History lives in git.

Last updated: 2026-12-25, after the full overhaul to version 2.

## Start here (new account or device)

1. `git clone https://github.com/Pratham2994/somaville.git`, then `npm install`, then `npm run dev` and open http://localhost:5173/.
2. Read `CLAUDE.md` (commands, rules), then `docs/PLAN.md` (the idea, the look, why version 1 was dropped), then `docs/FACTS.md`.
3. Checks that must stay green: `npm run typecheck`, `npm test` (15 model tests), `npm run build`.

## What happened

The owner rejected version 1 (the glowing night city): bad taste, not clear, a wrong-looking body, nothing meaningful. They asked for an overhaul with real thought behind it and said to build what we think is right. Version 2 keeps only the body model and the sourced facts. The old game is in git before the overhaul commit.

## Now

- Five stories play from start to end: 4 pm coffee, run for the bus, sugar rush, long day, flu. Each one: guess, watch, answer, change, keep.
- The body is real anatomy (BodyParts3D, CC BY 4.0), 2.8 MB, made by `scripts/anatomy.py` in Blender.
- Checked by script at 1280x800, 900x700, 390x844 and 844x390: no errors, no overlaps, every story finishes. Emulated sizes, not a real phone.
- One fresh critique was done and all 12 findings were fixed, three of them science mistakes.

## Known gaps

- The owner has not judged version 2 yet. Their taste decides what comes next.
- Not checked: a real phone, Safari, Firefox, frame rate on a weak laptop, a screen reader.
- There is no sound.
- Up close, the liver shows seams between its real segments, and the lungs are smooth, rebuilt shapes.
- The anatomy set has no leg muscles, so the bus story colours the skin over them.
- The name Somaville still means "body town", but the city is gone.

## Next

1. Get the owner's view of the look and the coffee story, and act on it.
2. Try it on a real phone.
3. Ideas for more stories: a hot day, holding your breath, a scare.
4. Ask the owner about the name and about GitHub Pages.

## Owner preferences (their global rules, in case this account does not have them)

- Replies: ASD-STE100 Simplified Technical English, short sentences, answer first, numbered steps, never drop "not" or "only", no em dashes anywhere (chat, code, docs, commits).
- Commits: subject one short imperative sentence under about 60 characters, body at most one or two short sentences, no bullet lists, no emojis. No AI credit line in commits or PR text.
- Never force-push, delete branches or rewrite pushed history. Never commit secrets.
- No time or effort estimates (say small, medium or large). Do the whole task.
- Code: lean, readable, comments only to say why, files under 800 lines, run typecheck and the real tests before saying done.
- When they reject something, question the idea first. Do not polish it.

## Open questions

- Host the game publicly on GitHub Pages? (needs the owner's yes)
- Keep the name Somaville?
