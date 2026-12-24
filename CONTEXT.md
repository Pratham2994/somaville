# Context

Where things stand, for the next session on any account or device. Rewrite the parts that change; do not append a diary. History lives in git.

Last updated: 2026-12-24, after the second round (coffee journey, narrow and sideways layouts).

## Start here (new account or device)

1. `git clone https://github.com/Pratham2994/somaville.git`, then `npm install`.
2. `npm run dev`, open `http://localhost:5173/`. One organ alone: `/preview.html?only=heart` (ids are in `src/world/layout.ts`).
3. Read `CLAUDE.md` (commands, rules), then `docs/PLAN.md` (product, architecture, decisions), `docs/FACTS.md` (every number with its source), `docs/BRIEF.md` (the brief the helper agents used).
4. Checks that must stay green: `npm run typecheck`, `npm test` (15 model tests), `npm run build`.
5. Real-WebGL screenshots: `node scripts/shot.mjs "<url>" shots/<name>.png [waitMs] [w] [h] ["js"]` (needs the Playwright Chromium that Claude's tools install; `shots/` is git-ignored). Read the PNG to judge looks.

## What this is, and the owner's brief

Somaville is a browser game: a living 3D city inside a human body, shown as a glass body at night. Organs are districts with lit windows, blood is traffic. The player gives the body coffee, a meal, a run, no sleep or the flu, and watches why it reacts.

The owner asked for a unique, fun, learning project that uses up the weekly limit, picked "Night Shift" (the body as a working city), and said: make it right, as accurate as possible, beautiful, learning plus fun plus cool facts, make every decision, surprise me with an insane product. They also asked that helper agents do the building (Opus 5.6 at medium effort), because a large single-session run kept getting blocked. Name chosen: Somaville. Style chosen: glowing night city inside a glass body (amber windows, coral arteries, teal veins, ink-teal dark world).

## Now

- Playable end to end. Model, 14 districts, blood network, glass body, HUD, inspector, labels, six missions with City reports, sound toggle, phone layout. All pushed to `main`.
- Mission 1 (Morning coffee) is a guided first run: only 5 vitals, one action button and 3 labels at the start, more appear step by step; every action flashes +/- changes on the vitals. The first coffee is a glowing mouthful that the camera follows from the mouth to the brain (`src/world/gulp.ts`); a click, a scroll or a restart lets go of it, and reduced motion skips it. Water and meals show a mouthful too, without the camera.
- All six missions were played to the end in the real 3D page by a script that only presses the highlighted button.
- Free play starts with 5 labels; the others show on hover or with the Labels button. A picked district gets a spotlight.
- Layout checked with no overlaps at 900, 1024, 1180, 1280 and 1366 px wide, and on phone sizes 390x844, 360x640 and 844x390 (sideways). These are emulated sizes, not a real phone.
- Frame rate on an Intel Arc 130T laptop GPU: 79 fps or more at 1440x900, and 58 or more at 1.5 times the pixels (heart close-up is the slowest).
- Two picky first-player reviews and one lean-code review are done.
- First review rounds: a fact audit (all fixes applied, see `docs/FACTS.md`) and a picky first-player review (all ten items addressed by two fix agents).
- Model numbers are checked against sources and locked by tests: caffeine peak 30 to 45 min and half-life 5 h, two-process sleep pressure, 17 h awake about 0.05 percent alcohol and 24 h about 0.10, meal glucose rise 30 to 60 mg/dL back under 100 within 4 h, run heart rate 150 to 185 and output 3 to 5 times rest, flu symptoms near day 2 and fizzling after a shot two weeks earlier.

## Known gaps (nothing here blocks play)

- Not checked: sound by ear, and a real phone.
- From far away the body is calmer and sharper, but it still reads partly as a medical hologram. The city is clear only in close-ups. The next idea is taller, fewer towers per district and less gut and vessel detail at far zoom.
- The heart close-up has few visible towers. The arms look like flat glass slabs up close.
- Flu has long quiet stretches (about 40 seconds before the first symptoms at 1 hr/s).
- Game-choice numbers (not facts) are listed in `docs/PLAN.md` under "What is simplified" and in `docs/FACTS.md` under "Game choices".
- GitHub Pages hosting is not set up, because it makes the game public and the owner has not said yes.

## Next

1. Make the whole-body view read as a city (see the gaps above).
2. Give the quiet part of Flu season something to watch.
3. Listen to the sound, and try a real phone.
4. Ask the owner about GitHub Pages.

## How the helper-agent build worked (reuse it)

The lead wrote the contracts first (`src/sim`, `layout.ts`, `api.ts`, `rhythm.ts`, `buildings.ts`, `glass.ts`, `stage.ts`, `src/dev/preview.ts`, `scripts/shot.mjs`, `docs/BRIEF.md`, `docs/FACTS.md`), then ran parallel Opus 5.6 medium-effort agents that each owned separate files: organs A, organs B, blood, world core, ui. Then a fresh reviewer and a fact auditor (report only, no edits), then two fix agents with split ownership. Agents never committed; the lead typechecked, tested, committed and pushed. Keep file ownership split to avoid clashes.

## Owner preferences (their global rules, in case this account does not have them)

- Replies: ASD-STE100 Simplified Technical English, short sentences, answer first, numbered steps, never drop "not" or "only", no em dashes anywhere (chat, code, docs, commits).
- Commits: subject one short imperative sentence under about 60 characters, body at most one or two short sentences, no bullet lists, no emojis. No `Co-Authored-By` or any AI credit line in commits or PR text.
- Never force-push, delete branches or rewrite pushed history. Never commit secrets.
- No time or effort estimates (say small, medium or large). Do the whole task, do not split into days.
- Code: lean, readable, comments only to say why, no banner or filename comments, files under 800 lines, run typecheck and the real tests before saying done, prefer end to end checks over unit tests (the model tests here guard numbers that could drift silently).
- Check web UI in a real browser and read screenshots; take screenshots only for looks.
- Project knowledge lives in the repo (`CLAUDE.md`, `CONTEXT.md`, `docs/PLAN.md`), not in auto memory. Pull at the start, update this file and push at the end of a piece of work.

## Open questions

- Host the game publicly on GitHub Pages? (needs the owner's yes)
