# Tagger

A terminal app (built with [Ink](https://github.com/vadimdemedes/ink) — React for CLIs) that finds
and embeds correct album artwork for music files that are missing a cover, using each file's
existing artist / album / title tags to look up official artwork on the
[iTunes Search API](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/).

Built for the common "bought hundreds of songs from iTunes, half of them have no cover" problem.

## Setup

Requires Node.js 22+.

```bash
npm install
```

### Dev build (while working on the code)

```bash
npm start          # compiles TypeScript + runs the app
# or: npm run build && node dist/cli.js
```

Dev mode scans the `music/` folder next to the project (so your real library
doesn't get touched while iterating). Drop test songs in there.

### Release build (single file you can copy around)

```bash
npm run build:release
```

This produces **`release/Tagger.command`** — one self-contained file (~3.5 MB)
with all app code and npm dependencies bundled in. Copy it into any folder of
songs and double-click it; macOS opens Terminal and runs the app.

Release mode scans **the folder where `Tagger.command` lives** (not your home
directory — Finder double-clicks often start with `pwd` set to `~`, so the
launcher resolves the script's own directory instead).

Node.js must still be installed on the machine (this bundles the app, not a
full Node runtime). Quit in release mode closes the Terminal window; in dev
mode Quit just returns you to your shell.

## Usage

### Dev (`npm start`)

1. Run the app. You'll see a main menu.
2. Choose **Sync song covers**.
3. Drop audio files into the `music/` folder next to the project (subfolders OK).
4. Select **Execute** and follow the on-screen progress.
5. **Quit** is available on every menu screen.

### Release (`Tagger.command`)

1. Run `npm run build:release` once to create `release/Tagger.command`.
2. Copy `Tagger.command` into the folder of songs you want to tag.
3. Double-click it (or run `./Tagger.command` from Terminal).
4. Same flow as dev — **Quit** closes the Terminal window when you're done.

### During a sync run

- **Pause** (`p`) or **stop** (`s`) while processing. Progress is saved continuously, so you
  can quit entirely and resume later.
- At the end (or after stopping), a summary screen lets you:
  - **Resume remaining** — pick up where you left off.
  - **Retry failed / not-found** — re-attempt songs that errored out or had no confident match.
  - **Override existing covers** — re-fetch and overwrite art for songs that already had one
    (nothing is overwritten unless you explicitly choose this).

## How matching works

For each file, tags are read with [`node-taglib-sharp`](https://github.com/benrr101/node-taglib-sharp)
(supports mp3, m4a/m4b/mp4, flac, and more). Artwork is looked up on the iTunes Search API, in order:

1. **Album search** (artist + album) — one lookup covers every track on that album, and results are
   cached per album for the whole run, since most folders have many songs per album.
2. **Track search** (artist + title) as a fallback if there's no confident album match. If this
   resolves the artwork, it's also backfilled into the album cache so the rest of that album's
   tracks reuse it instead of re-searching.

Candidate results are scored with string similarity against your file's own tags; anything below a
confidence threshold is treated as "not found" rather than risking the wrong cover. Artwork is
requested at 600×600 (Apple's reliable high-res tier) and embedded as the front cover.

**Scoring, and a real bug we hit:** early on, album search scored candidates as a 50/50 weighted
average of artist-similarity and album-similarity. That let a coincidental exact album-title match
on a *completely different artist* slip past the threshold — e.g. searching "ONE OK ROCK DETOX"
matched a candidate literally titled "Detox" by the band Treble Charger, because the perfect album
name match dragged the average up despite the artist being nothing alike (and the real ONE OK ROCK
album wasn't returned as a distinct album-search result at all, only as a track-search result).
The fix: every field (artist + album, or artist + title) must independently clear a minimum
similarity floor before a candidate is even considered (`MIN_FIELD_SCORE` in `config.ts`), and the
combined score uses a geometric mean instead of an average, so one weak field can't be masked by
one strong field. String comparison also treats one title fully containing another (e.g. "Thriller"
vs. "Thriller (Special Edition)") as a strong match rather than penalizing it for length, since
edition/version suffixes are noise, not signal.

Known-DRM'd files (`.m4p`) are detected and marked unsupported, since they can't be modified.

## How it was built

A quick technical walkthrough of the implementation, for future reference.

**Stack:** [Ink](https://github.com/vadimdemedes/ink) 7 + React 19 + TypeScript (Node ESM, `NodeNext`
module resolution, compiled with `tsc`). Ink renders React components to the terminal instead of the
DOM, so the UI is written the same way you'd write any React app — `Box`/`Text` components, hooks,
state — instead of manually managing `console.log` output. Ink 7 requires Node 22+.

**Navigation model:** `App.tsx` holds a single piece of state — which "feature" is active — and
renders either the main menu or the active feature's root component. The main menu itself is
data-driven (`features/registry.ts`): each entry is just `{ id, label, description, Component }`,
so adding a future feature is one array entry plus a new folder under `src/features/`, with no
changes needed to navigation code. Each feature owns its own internal screen state (e.g. Sync Covers
has `intro → processing → summary`); the parent only knows "am I inside a feature or not."

**Batch job engine (`lib/syncCoversJob.ts`):** an `EventEmitter` subclass that scans the folder,
loads/reconciles a persisted job state, and processes files one at a time in a loop, emitting
`progress` events the UI subscribes to. Pause is implemented as a flag the loop polls between files
(current file always finishes cleanly before pausing); stop is the same mechanism but ends the run
instead of resuming. Retry and override are just "reset these specific file records back to
`pending`, then run the loop again" — there's no separate code path for them.

**Resumability (`lib/jobState.ts`):** progress is written to a hidden JSON file
(`.tagger-state.json` inside the scanned folder) after *every* file (write-to-temp-then-rename, to avoid a
half-written file if the process is killed mid-write). On re-entering the feature, the folder is
rescanned and reconciled against this file: files no longer present are dropped, new files are added
as `pending`, and everything else keeps its prior status. This is what makes stop-and-relaunch-later
work with no special "resume" code path — it's the same reconciliation that runs every time.

**Cover embedding (`lib/tagAdapter.ts`):** `node-taglib-sharp` reads/writes both ID3v2 (mp3) and
MP4/QuickTime atoms (m4a/m4b), so the same code path handles the two most common iTunes formats
without shelling out to `ffmpeg`/`AtomicParsley`. A picture is embedded via
`Picture.fromFullData(ByteVector.fromByteArray(bytes), PictureType.FrontCover, mimeType, "Cover")`,
replacing `tag.pictures` entirely (so re-running with "override" cleanly swaps the old cover instead
of appending a second one).

**Network layer (`lib/artworkProvider.ts`):** requests go through a `p-queue` queue configured with
`intervalCap`/`interval` to stay under iTunes' informal ~20 requests/minute throttle, with a
per-request timeout (`AbortController`) and exponential-backoff retries on timeouts/5xx/429. An
in-memory cache keyed by normalized `artist||album` (and `artist||title`) avoids re-querying the API
for every track of the same album.

**A subtle Ink quirk:** the terminal wasn't reliably returning control after selecting "Quit" —
`useInput`'s raw-mode stdin listener doesn't always fully release when Ink unmounts, which can leave
the Node process alive with nothing left to do. Since `render().waitUntilExit()` only resolves after
Ink has finished flushing output, it's safe to follow it with an explicit `process.exit(0)` in
`cli.tsx` — a common, documented pattern for Ink-based CLIs.

**Testing approach:** there's no test suite (this was built interactively), but the app was
validated by scripting a pseudo-TTY (Python's `pty` module) to drive the real compiled CLI —
sending actual keystrokes and reading real terminal output — combined with synthetic audio files
generated via `ffmpeg` (tagged with real artist/album/title metadata) to exercise the full pipeline
end-to-end: matching, downloading, embedding, skip/override, stop/resume, and pause, then verifying
the embedded artwork byte-for-byte against the expected cover.

**Dev vs release builds:** `IS_RELEASE_BUILD` is baked in at bundle time via esbuild's `--define`
(see `scripts/build-release.mjs`). Dev scans `music/` next to the repo; release scans
`process.env.TAGGER_RELEASE_CWD`, set by the `.command` launcher to the script's directory.
The release artifact is a self-extracting shell script: macOS only executes `.command` files in
Terminal on double-click, but Node's ESM loader rejects that extension, so the launcher extracts
the bundled `.mjs` payload to a temp file and runs it. Quit behavior differs via
`lib/terminalWindow.ts`, which closes the owning Terminal.app window on macOS release builds only.

## Project layout

```
src/
  cli.tsx                 entry point
  App.tsx                 top-level navigation (main menu <-> feature)
  features/
    registry.ts            <- add new main-menu features here
    MainMenu.tsx
    syncCovers/             the "Sync song covers" feature (Intro/Processing/Summary screens)
  lib/
    fileScanner.ts          recursive folder scan
    tagAdapter.ts           read/write tags + embed cover art
    artworkProvider.ts      iTunes lookup, matching, caching, rate limiting, retries
    jobState.ts             persistence for pause/resume
    syncCoversJob.ts         batch job orchestration
    quit.ts                 shared Quit menu item + hook
    terminalWindow.ts       close Terminal.app window on release quit (macOS)
  components/               reusable Ink UI bits (SelectMenu, ProgressBar, Spinner)
scripts/
  build-release.mjs         bundles dist/ into release/Tagger.command
```

To add a new feature to the main menu later, create a component under `src/features/<name>/` and
add one entry to `MENU_ENTRIES` in `src/features/registry.ts`.
