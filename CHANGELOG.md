# Changelog

Versions follow [Semantic Versioning](https://semver.org): a major number for changes that break saved packs or settings, a minor number for new features, a patch number for fixes. Each release is tagged `vX.Y.Z`.

## Unreleased

- Sign-in is with Google; the emailed sign-in link is removed
- Syncing is shown clearly: a coloured sync icon in the header, and a progress line while packs are copied, as on a first sign-in on a new device
- The Answers link opens in the same tab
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
