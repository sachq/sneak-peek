# Changelog

Versions follow [Semantic Versioning](https://semver.org): a major number for changes that break saved packs or settings, a minor number for new features, a patch number for fixes. Each release is tagged `vX.Y.Z`.

## Unreleased

## 1.1.0 - 2026-12-26

- Sign-in is with Google; the emailed sign-in link is removed
- Syncing is shown clearly: a coloured sync icon in the header, and a progress line while packs are copied, as on a first sign-in on a new device
- The Answers link opens in the same tab
- Pictures of people, films and TV shows from TMDB, with the host's own TMDB key: in the internet search and first in an AI fill
- Public packs: a Public checkbox in the pack editor, off by default, and a Public packs tab on the Packs page where signed-in hosts see shared packs, their own included, and can add their own copy of other hosts' packs
- The pack editor counts the images with no answer, marks them in the strip and steps to the next one
- The pack editor has a Save button and no longer saves every change by itself; a new pack is created on its first save, and leaving with unsaved changes asks first
- Picture sources are one list, so a new one is a single entry
- Pictures the host adds are accepted down to 300×300 pixels, where the minimum was 500×500, and the crop tool zooms every picture up to 3×, where zoom used to stop at a 500×500 crop; anything under 500×500 carries a note that it may look soft on a TV
- The crop square has one even frame; its edge lines no longer double up or miss the corners
- An AI fill tries several pictures for each answer and, when none reaches 500×500, uses the best smaller one and says so, where it used to skip the answer
- A How to play page, reached from a help icon in the header
- The Answers page follows a game played on another device signed in to the same account
- The header shows only the logo mark on small screens
- Link preview tags and a share image
- Pages have plain addresses such as `/packs` in place of `/#/packs`; old addresses still open

## 1.0.0 - 2026-12-24

First release.

- Tile-reveal game for two to six teams on 5x5 or 3x3 boards, with one timer per image
- Pack editor with cropping, and pack export and import
- Images from Wikimedia Commons, Openverse or a pasted picture address
- Packs filled by AI with the host's own Anthropic API key
- Optional sign-in and sync of the host's own packs and settings through Supabase
