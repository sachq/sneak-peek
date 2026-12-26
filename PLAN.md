# Tile-reveal guessing game: build plan

A shared-screen party game for two to six teams. One laptop is mirrored to a TV. Each round hides a square image under a grid of numbered tiles; teams take turns uncovering a tile and guessing what the image is. The app is a static build that runs without a server; signing in to sync packs between devices is optional.

## Scope

In the first version:

- Packs of images created by the admin
- Two to six teams taking turns
- Host judges guesses out loud and records the result with the keyboard
- One timer per image
- Settings page
- Pack export and import for reuse
- Adding an image from the internet in the pack editor: a search of one of the picture sources, or a pasted picture address. The sources are one list in `src/data/internet.ts` (Wikimedia Commons, Openverse and TMDB today); each entry says what it is called, whether it needs the host's own key, which kinds of answer it suits, and how to search it, and the search dialog, Settings and the AI fill all read that list, so a new source is one more entry. Openverse and TMDB results are not filtered. A source that needs a key (TMDB, for people, films and TV shows) is locked until the host enters their own key in Settings, where it is kept in that browser; Settings carries the credit line a source asks for.
- Filling a pack with AI from its category and an optional note from the host on what they want: Claude writes the answers and descriptions, and says whether each answer is a person, a film, a TV show or something else. Each picture is looked for first in the sources that suit that kind of answer and have a key if they need one, then on Wikipedia and Wikimedia Commons. Up to six pictures are tried for an answer: the first of at least 500×500 pixels is used; if there is none, the biggest smaller one of at least 300×300 is used and the host is told which answers got one. The right picture matters more than a sharp one: a source's result counts only when it is filed under the answer's own name, a Wikipedia article found by searching counts only under that name, a Wikimedia Commons file must mention the answer, and once a picture sure to be of the answer is in hand, even a small one, unsure ones are not tried. A person's picture is cropped near the top, where the face usually is; anything else is cropped in the middle.
- Optional sign-in with Google, with the host's own packs and settings synced through a Supabase project. Without an account, or in a build with no Supabase project, the app works as before
- The Answers page on another device: signed in to the same account, the host's phone or tablet lists the answers and follows the game being played on the laptop

Out of scope (do not build):

- AI-drawn images
- Any network use outside the pack editor's two online features, sync and the gallery of public packs. Setting up and playing a game work offline; the only thing a game sends, and only when the host is signed in and online, is where it has got to (see Sync)
- Sharing packs in any way other than the public gallery: no links for signed-out people, no private sharing with chosen accounts, and no names, ratings or comments in the gallery
- A server of our own, or keeping the AI key on a server
- Players on their own phones
- Typed guesses matched by the app
- A timer per turn
- Scoring variants

## Game rules

Each round hides one square image under a grid of tiles (5x5 by default, numbered 1 to 25, or 3x3).

1. The team on turn picks one covered tile, and it is revealed.
2. The same team makes one guess out loud.
3. The host marks the guess correct or wrong.
4. A correct guess scores and ends the round. A wrong guess passes the turn to the next team, in order, wrapping round to the first.

Scoring:

- A correct guess scores one point per tile still covered, with a minimum of 1.
  On 5x5: correct after the first tile scores 24; after ten tiles, 15.
- Once every tile is revealed, teams keep taking turns to guess for 1 point.
- A round the host ends with no correct guess scores 0 for every team.

Timer:

- One countdown runs per image and is shared by all teams.
- When it reaches zero, the turn in progress finishes and the board locks.
- The host then chooses to reveal the answer for 0 points or to continue untimed.

Round end:

- The remaining tiles animate away, then the answer title and its short description appear.
- The team that starts moves on by one, in the same order, from one image to the next.

## Stack

| Concern | Choice | Reason |
| --- | --- | --- |
| Framework | Vite + React + TypeScript | Small single-page app with no server needs. Pages have plain addresses (`/packs`, `/packs/<id>`, `/settings`, `/answers`) read by one small hook, with no routing library; the host must answer every address with `index.html`, and the site sits at the root of its domain |
| Game state | One `useReducer` | The game is a small state machine; no state library |
| Pack storage | Dexie (IndexedDB) | Images are blobs; localStorage is too small |
| Settings and game in progress | localStorage | Small JSON; a refresh restores the board |
| Board | CSS grid | One image with tile overlays on top |
| Cropping | `react-easy-crop` | Manual square crop in the pack editor |
| Styling | Tailwind CSS + shadcn/ui | Ready-made accessible components; one theme file gives the light and dark themes |
| Tests | Vitest, reducer only | All the rules live in the reducer |
| Sync (optional) | Supabase: Google sign-in, Postgres, file storage, Realtime | Hosted, so there is no server to run; the browser talks to it directly |
| Hosting | Static build, run locally | No dependency on the venue's Wi-Fi |

Browser storage belongs to one browser on one machine. Moving a pack to another laptop requires the export file, or signing in on both.

### Sync

The copy in the browser is the working copy: every screen reads and writes it, and a game uses nothing else. When the host is signed in and online, sync copies packs and settings between the browser and the host's Supabase account.

- The newest change wins, per pack, by the time it was saved. A delete counts as a change, so a pack deleted on one device is removed from the others unless it was edited after that.
- Deleting a pack removes its row from `packs`, and the database removes its `rounds` rows with it. The server keeps no trace of a deleted pack, so each browser remembers which packs it has seen there: one that is then missing was deleted on another device.
- A pack is a row in `packs`, and each of its images is a row in `rounds` that points to it (one pack, many rounds, in `position` order). A pack and its rounds are saved together by the database function `save_pack`, so a pack is never left half-written.
- Pictures are stored once each, named by their SHA-256, in a private bucket with one folder per account.
- Row-level security lets an account reach only its own rows and files.
- Sync runs on sign-in, when the app opens, a few seconds after a change, when the connection comes back, and from "Sync now". Pack and settings sync waits while a game is being played.
- Live position: while the host is signed in and online, the device playing a game saves where it has got to in the one-row-per-account table `live_games`: the pack, when that pack was last saved, the playing order, the image now in play and whether the game is over. It is sent when the image changes, not for each tile or score, and an empty row is sent when the game ends. It is best effort: the game never waits for it, and signed out or offline nothing is sent. The Answers page on another device signed in to the same account watches that row through Supabase Realtime. A row not updated for a day is ignored. The checks are pure functions in `src/data/sync/live.ts`, covered by tests.
- Not synced: the Anthropic API key, the light or dark choice, and the game in progress beyond the live position above (no tiles, scores or timer).
- The decisions are a pure function, `planSync` in `src/data/sync/plan.ts`, covered by tests.
- Public packs: the pack editor has a Public checkbox, unticked by default and usable only while signed in. A public pack that has synced is listed under the Public packs tab of the Packs page (`/gallery`), where signed-in hosts see its name, category and number of images, their own marked as theirs, and can add their own private copy of it, images and answers included; the copy has new ids and does not follow the original. Unticking Public takes the pack off the list. The tables stay readable by their owner only: the list and a pack's contents come from two database functions (`public_packs`, `public_pack`), and a storage rule lets a signed-in host download a picture only when it belongs to a public pack. The gallery code is `src/data/sync/gallery.ts`; it runs only when a signed-in host opens the gallery or copies a pack.

Setting it up (once, by the owner of the build):

1. Create a project at supabase.com.
2. Run `npx supabase login`, then `npx supabase link --project-ref <ref>`.
3. In `supabase/config.jsonc`, set `auth.site_url` and `auth.additional_redirect_urls` to the addresses the app is served from (for local use, `http://localhost:5173`).
4. Preview with `npx supabase db push --dry-run` and `npx supabase config diff`, then apply with `npx supabase db push` and `npx supabase config push`. The tables, bucket and access rules are in `supabase/migrations/`.
5. Copy `.env.example` to `.env.local` and fill in the project URL and the public (anon or publishable) key. Never use the `service_role` or secret key.
6. Restart the dev server or rebuild.

Every later change to the database goes in a new file made with `npx supabase migration new <name>`.

## Data model

```ts
type Team = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';  // a game uses the first two to six

interface Round {
  id: string;
  image: Blob;          // square, resized to about 1000x1000 on upload
  answer: string;       // title shown at the reveal
  description: string;  // short text shown under the title
  source?: { image: Blob; area: { x: number; y: number; width: number; height: number } };
                        // uncropped picture and the square cut from it: the reveal zooms
                        // out to it, and the pack editor uses it to adjust the crop
}

interface Pack {
  id: string;
  name: string;
  category: string;     // required: one category for the whole pack, shown as a hint when the setting is on
  rounds: Round[];
}

interface Settings {
  gridSize: 3 | 5;              // default 5; odd sizes only
  timerSeconds: number | null;  // null = timer off
  showCategory: boolean;
  sound: boolean;
  teamNames: Partial<Record<Team, string>>;  // one entry per team in the game; edited on the game setup screen
}

type Phase = 'picking' | 'guessing' | 'timeUp' | 'roundOver' | 'gameOver';

interface GameState {
  packId: string;
  settings: Settings;         // snapshot taken at START_GAME
  order: number[];            // playing order: indexes into the pack's images, shuffled at START_GAME
  roundIndex: number;         // position in `order`
  revealed: boolean[];        // gridSize * gridSize entries
  turn: Team;
  startingTeam: Team;
  scores: Partial<Record<Team, number>>;  // one entry per team in the game
  phase: Phase;
  deadline: number | null;    // epoch ms; null = untimed or paused
  pausedMs: number | null;    // remaining time while paused
  timeExpired: boolean;       // timer ran out during a turn
  history: GameState[];       // for undo
}
```

- Random order: every game plays the pack's images in a fresh random order. The shuffle happens outside the reducer, which stays free of randomness, and is passed in with `START_GAME`. The order set in the pack editor is only how the editor lists them.
- Answer codes: each image has a short code derived from its id, shown on the play screen. The Answers page, opened in a second tab kept off the TV or on another device signed in to the same account, lists every code with its answer in playing order and follows the game in progress. A game in the same browser is followed from its saved copy, with no network. If the other device's copy of the pack is older than the one being played, the page says so.
- Settings snapshot: the game copies the settings at start, so a change made mid-game applies only to the next game.
- Deadline, not a counter: remaining time is computed from the clock, so a refresh or a throttled tab cannot corrupt it.
- Grid size and scoring: points scale with the grid (maximum 8 on 3x3, 24 on 5x5), so the grid stays fixed for a whole game.

## State machine

One pure reducer holds every rule. The game is always in exactly one phase.

Transitions:

- `picking` -> `guessing`: a tile is picked
- `guessing` -> `picking`: wrong guess, turn passes (tiles remain, timer not expired)
- `guessing` -> `guessing`: wrong guess with no tiles left, turn passes
- `guessing` -> `roundOver`: correct guess, team scores
- `picking` -> `timeUp`: timer runs out
- `guessing` -> `timeUp`: wrong guess after the timer ran out
- `timeUp` -> `picking`: host continues untimed (`guessing` if no tiles are left)
- `picking` / `guessing` / `timeUp` -> `roundOver`: host reveals the answer, 0 points
- `roundOver` -> `picking`: next image
- `roundOver` -> `gameOver`: after the last image

Actions:

| Action | Allowed in | Effect |
| --- | --- | --- |
| `START_GAME(order)` | no game running | Snapshots the settings and the shuffled playing order, loads the first image, starts the timer |
| `PICK_TILE(i)` | picking | Reveals tile `i` and moves to guessing |
| `GUESS_CORRECT` | guessing | Adds `max(coveredTiles, 1)` to the team on turn and moves to roundOver |
| `GUESS_WRONG` | guessing | Switches the turn and moves to picking, or to timeUp if the timer has run out |
| `TIMER_EXPIRED` | picking, guessing | In picking, moves to timeUp at once. In guessing, sets `timeExpired` so the turn can finish |
| `CONTINUE_UNTIMED` | timeUp | Clears the deadline and returns to picking |
| `REVEAL_ANSWER` | picking, guessing, timeUp | Moves to roundOver with no points |
| `NEXT_ROUND` | roundOver | Loads the next image and moves the starting team on by one, or moves to gameOver after the last image |
| `PAUSE` / `RESUME` | picking, guessing | Freezes and restores the countdown using `pausedMs` |
| `UNDO` | any | Restores the board, turn and scores from `history`; never rewinds the clock |

- Pure reducer: actions that touch the timer carry `now` in their payload. The reducer never reads the clock.
- An action dispatched in a phase where it is not allowed returns the state unchanged.
- Undo: every move (tile pick, guess, reveal, next image) pushes the prior state to `history`. Timer actions (`PAUSE`, `RESUME`, `TIMER_EXPIRED`, `CONTINUE_UNTIMED`) are not undo steps. While a round is in play, undo leaves the timer exactly as it is, so it never gives time back or un-pauses.

## Screens

| Screen | Theme | What it holds |
| --- | --- | --- |
| Pack editor | Light | Edits are kept in the editor until Save is pressed; a new pack is stored only on its first save, and leaving with unsaved edits is asked about first. Image upload, manual square crop (adjustable later: zoom and re-position; a picture the host adds must be at least 300×300 pixels, any picture zooms up to 3×, and an image or crop under 500×500 carries a note that it may look soft on a TV), pack name and category, answer title, description, round order, export and import |
| Settings | Light | Timer on or off and its duration, grid size, category hint, sound |
| Game setup | Light | Pack choice, team names with add and remove (two to six teams), start button |
| Public packs | Light | A tab of the Packs page, for signed-in hosts: public packs by name, category and image count; other hosts' packs have Add to my packs, the host's own are marked and lead to their editor |
| How to play | Light | The rules in short for the host: what to set up, a turn step by step, scoring, the timer and the host's keys. Reached from a help icon in the header |
| Answers | Light | For a second tab off the TV, or the host's phone: each image's code, thumbnail, answer and description in playing order, with the current image marked |
| Play | Dark | Board in the middle; the team on turn named above it; countdown top right; the image count and category hint centred in the menu row above the board; a score table of every team on the left under the menu, with the points just won shown beside the winning row; the image's answer code under the board; the space below is kept for notices and the answer |
| Time up | Dark | Locked board with two choices: reveal or continue untimed |
| Round reveal | Dark | Tile animation, zoom out from the cropped square to the whole picture, answer title, description, points awarded |
| Final scoreboard | Dark | Totals and the winning team, or a tie when the top score is shared |

- Host controls: keyboard shortcuts for correct, wrong, undo, reveal, pause and next image.
- The play screen never renders the answer before the round ends, because the laptop is mirrored to the TV.
- Export file: one JSON file per pack, with the images embedded as base64 (the cropped square and, when the pack has it, the uncropped picture).

## Look and feel

The shadcn/ui default look (neutral palette, crisp borders, small radii, minimal shadows): light or dark for the admin pages (a switch in the top menu, remembered in localStorage; the system setting until one is chosen), always dark for the play screens.

| Element | Admin pages (light shown; dark mirrors the play screens) | Play screens (dark) |
| --- | --- | --- |
| Background | White | Near-black |
| Text | Near-black | White |
| Accent | Neutral: near-black primary buttons | One colour per team |
| Type | Compact, tightly tracked headlines | Sized in viewport units for a TV |
| Surfaces | Bordered cards, plain top bar with a bottom border | Bordered tiles, no chrome around the image |
| Motion | Short ease-out transitions | Staggered tile flip at the reveal |

- Font: Montserrat, bundled with the app so it works offline.
- Theme: colours, radii, spacing, type sizes and easing live as CSS variables in `src/styles/index.css`, with one set of values per theme. Components come from shadcn/ui and live in `src/components/ui`.
- Team colours: each team has its own colour on its name, at the top on its turn and in the score table.

## Milestones

Build one milestone per session. Do not start the next until the current one meets its "done when".

1. **Playable core**: design tokens, the reducer with Vitest tests, and the play screen with hardcoded images.
   Done when the reducer tests pass and a full round can be played and scored.
2. **Content**: pack editor with the crop tool, Dexie storage, settings page and game setup.
   Done when a pack created in the editor survives a refresh and plays through.
3. **Finish**: timer and time-up screen, reveal animation, export and import.
   Done when an exported pack imports in another browser and a timed game runs to the final scoreboard.
4. **Buffer**: fixes from a dry run on the TV.

Reducer tests must cover at least: scoring at several tile counts, the 1-point minimum, wrong guess with no tiles left, timer expiry in picking and in guessing, continue untimed, reveal for 0 points, rotating starting team, turn order with more than two teams, undo, and actions ignored in the wrong phase.
