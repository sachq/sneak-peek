# Sneak Peek

A shared-screen party game for two to six teams. A square image is hidden under a grid of numbered tiles; teams take turns uncovering a tile and guessing what the image is. The fewer tiles uncovered, the more a correct guess scores.

One laptop is mirrored to a TV. The host judges guesses out loud and records the result with the keyboard.

## Features

- Packs of images made in the built-in editor, with cropping
- 5x5 or 3x3 boards, one timer per image, two to six teams
- Pack export and import
- Public packs: tick Public on a pack to list it for other signed-in hosts, and add your own copy of theirs from the Public packs page
- Images from the internet: a search of Wikimedia Commons, Openverse or TMDB (with your own TMDB key), or a pasted picture address
- Packs filled by AI from a category, using your own Anthropic API key
- Optional sign-in with Google to copy your own packs and settings between devices
- Answers on a second tab, or on your phone: signed in to the same account, it follows the game as it goes

The app is a static build with no server of its own. Setting up and playing a game work offline; everything is kept in the browser.

## Getting started

You need Node.js and npm.

```bash
npm install
```

```bash
npm run dev
```

Then open `http://localhost:5173`.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm test` | Run the tests |
| `npm run build` | Make the production build in `dist` |
| `npm run preview` | Serve the production build locally |

## Optional features

**AI packs.** Enter your Anthropic API key in Settings. It is kept in that browser only and is sent straight to Anthropic when you ask for a pack.

**TMDB pictures.** Enter your TMDB API key in Settings to take pictures of people, films and TV shows from [TMDB](https://www.themoviedb.org). It is kept in that browser only and sent only to TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.

**Sync.** Sync uses a Supabase project of your own. Copy `.env.example` to `.env.local`, fill in the project URL and the public key, and follow the setup steps in the Sync section of [PLAN.md](PLAN.md). Without these values the app works with no account and no network.

## How it is built

Vite, React and TypeScript, with Tailwind CSS and shadcn/ui. All game rules live in one pure reducer (`src/game/reducer.ts`). Packs are stored in IndexedDB through Dexie. The full specification, including the rules, data model and scope, is in [PLAN.md](PLAN.md).

## Licence

[MIT](LICENSE)
