# Tile-reveal guessing game

A shared-screen party game for two teams: a square image is hidden under numbered tiles, and teams take turns uncovering a tile and guessing. The full specification is in `docs/PLAN.md`. Read it before writing code, and treat it as the source of truth for rules, data model and scope.

## Stack

- Vite + React + TypeScript (strict mode)
- Game state: a single `useReducer`; no state library
- Storage: Dexie (IndexedDB) for packs, localStorage for settings, the game in progress and the host's AI key and picture-source keys
- Sync (optional): Supabase (`@supabase/supabase-js`, loaded on first use) for email-link sign-in and copying the host's own packs and settings between devices; database changes are migrations in `supabase/migrations/` pushed with the Supabase CLI, and the build takes two public values from `.env.local`
- AI: `@anthropic-ai/sdk`, loaded on first use, called from the browser with the host's own key
- Styling: Tailwind CSS + shadcn/ui (components in `src/components/ui`), with design values as CSS variables in `src/styles/index.css`
- Cropping: `react-easy-crop`
- Tests: Vitest

## Commands

- `npm run dev`: start the dev server
- `npm test`: run the Vitest suite
- `npm run build`: production build
- `npm run preview`: serve the production build locally

## Rules for this codebase

- No server of our own. The app runs from a static build, and setting up and playing a game must work offline. Signing in is optional; without an account, or without a Supabase project in the build, the app works with no network at all.
- Network calls are allowed only in the pack editor's two online features: adding an image from the internet (`src/data/internet.ts`, where every picture source is one entry in `PICTURE_SOURCES`; a new source is added there, not in a file or screen of its own) and filling a pack with AI (`src/data/aiPack.ts`). They run only when the host asks, straight from the browser. The one other place is sync (`src/data/sync/`), which runs only while the host is signed in; it includes the gallery of public packs (`src/data/sync/gallery.ts`), which runs only when the host opens it or copies a pack from it. Pack and settings sync never runs while a game is being played. The single exception during a game is its live position (`src/data/sync/liveRemote.ts`), sent so the Answers page on the host's other devices can follow: it is best effort, carries no answers, tiles or scores, and the game never waits on it or changes because of it. Nothing else may call the network.
- The browser's copy of a pack is the working copy. Screens read and write it through `src/data/db.ts`; only sync talks to Supabase. Sync decisions live in the pure `planSync` (`src/data/sync/plan.ts`) and are tested there.
- All game rules live in the reducer. Components dispatch actions and render state; they never compute scores or decide phase changes.
- The reducer is pure. It never reads the clock, storage or randomness. Actions that touch the timer carry `now` in their payload.
- An action dispatched in a phase where it is not allowed returns the state unchanged.
- Store the timer as a `deadline` timestamp, never as a counter that ticks down.
- The play screen must never render the answer before the phase is `roundOver`.
- Colours, radii, spacing, type sizes and easing come from the theme file (`src/styles/index.css`). No arbitrary colour, size, radius or easing values in screens. The files in `src/components/ui` are shadcn's own and are left as generated.
- Do not add anything listed as out of scope in `docs/PLAN.md`.

## How to work

- Build one milestone from `docs/PLAN.md` per session, in order.
- A milestone is finished only when its "done when" condition holds and `npm test` passes.
- Write or update reducer tests in the same change as any rule change.
- If the plan is ambiguous or contradicts itself, stop and ask instead of choosing.
- Commits are made on the owner's behalf. Never add a Claude signature to a commit message: no `Co-Authored-By` line and no "Generated with Claude Code" line.
