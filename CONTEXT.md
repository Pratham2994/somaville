# Context

Where things stand, for the next session on any account or device. Rewrite the parts that change; do not append a diary. History lives in git.

Last updated: 2026-12-24, end of the first build session.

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
- Mission 1 (Morning coffee) is a guided first run: only 5 vitals, one action button and 3 labels at the start, more appear step by step; every action flashes +/- changes on the vitals; caffeine motes (gold) ride the carotid arteries to the brain.
- Review rounds done once each: a fact audit (all fixes applied, see `docs/FACTS.md`) and a picky first-player review (all ten items addressed by two fix agents).
- Model numbers are checked against sources and locked by tests: caffeine peak 30 to 45 min and half-life 5 h, two-process sleep pressure, 17 h awake about 0.05 percent alcohol and 24 h about 0.10, meal glucose rise 30 to 60 mg/dL back under 100 within 4 h, run heart rate 150 to 185 and output 3 to 5 times rest, flu symptoms near day 2 and fizzling after a shot two weeks earlier.

## Known gaps (nothing here blocks play)

- Not checked at all: sound by ear, a real phone, reduced motion, widths 900 to 1360 px.
- Missions 2 to 6 were played end to end only with `?noworld` (no 3D). A run of each in the full 3D page is still to do. The last flu run in the real page was started but its result was not read.
- Heart close-up frame rate was seen low once while other programs loaded the GPU; recheck on an idle machine. Target is 50 fps or better on a laptop GPU.
- Phone: arms still pass behind some label tags; Free play vitals scroll to leave room for the body.
- The full-body look was improved (brighter windows, dimmer muscle, vessels and bones at rest) but has had one critique round only. It should read as a night city, not a medical diagram. Judge it again with fresh eyes.
- Game-choice numbers (not facts) are listed in `docs/PLAN.md` under "What is simplified" and in `docs/FACTS.md` under "Game choices".
- Lean-code stake: 3 new functions used once (`liveTwin`, `nextStep` in `src/main.ts`, `reason` in `src/ui/hud.ts`); acceptable, inline them if a reviewer prefers. No fresh lean-code agent review was run.
- GitHub Pages hosting is not set up, because it makes the game public and the owner has not said yes.

## Next

1. Play all six missions in the real 3D page, fix anything flat or broken.
2. Second critique round by a fresh agent on the full-body look and the first 10 seconds.
3. Idle-machine performance check, then phone check.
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
