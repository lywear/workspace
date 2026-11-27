# 0.7.0 validation

## Commands

- `npm run test:widgets`: typed defaults, archive payloads, real calendar dates, leap years, recurrence, scheduled streaks, timestamp arithmetic, live binding helpers, missing sources, duplication, container copies, board transfer, templates and archive restoration. Passed.
- `npm run build`: TypeScript and production Vite build passed. The initial JavaScript chunk is 513.68 kB / 159.42 kB gzip. Existing large-chunk and upstream Zod annotation warnings remain; no runtime dependency was added. Widget validation is in the lazy archive chunk.
- `npm run check:paths` and `git diff --check`: passed.
- Start `npm run preview -- --host 127.0.0.1 --port 5175`, then `WORKSPACE_URL=http://127.0.0.1:5175 npm run test:chromium`. Requires Chromium at `/usr/bin/chromium`, or set `CHROMIUM_PATH`. The widget and integration scenarios passed in focused segments in Chromium 156.0.8078.79 with no page errors. `TEST_INTEGRATION_ONLY=1` runs the archive/template/Trash segment.

The Chromium suite uses isolated IndexedDB fixtures and checks click/drag creation, 58/232 px expansion, pinning, 12 px panel separation and unchanged camera, live checklist/table bindings, missing sources, undo/redo, remapped duplication, grouping, clipboard, resizing, renaming, persistent timer modes/history, recurring occurrences, editable charts, habit schedules/history, Kanban drag/drop/priority/deadline, both themes, accent and RU/EN changes, full ZIP round-trip, templates and board Trash recovery. It covers reduced motion and a 390 × 700 viewport fallback. A separate normal-motion check passed spring interruption/reversal, independent panel expansion and unchanged camera.

The existing `firefox-smoke.mjs` scenarios were run in Chromium using a temporary adaptation for current main's generic video template label and YouTube API handshake. Provider responses were mocked. Embedded media mount/original link, Content Studio project/storyboard persistence and archive restore passed. Firefox itself and actual provider playback were not verified in this run.

## Focused performance comparison

Baseline: `main` at `3a31118`. Both branches used Vite 6.4.6 development servers, isolated dependency caches, the same Chromium process, reduced motion, a 1440 × 900 viewport, 180 note cards and 179 connections. `scripts/workspace-performance.mjs` dispatches the same pan/zoom input, discards one warm-up run and measures three runs per branch. No other browser tests ran during measurement.

| Branch | p95 frame interval, ms | Maximum frame interval, ms |
| --- | --- | --- |
| main | 16.7 / 16.8 / 16.8 | 16.8 / 33.3 / 33.4 |
| 0.7.0 | 16.8 / 16.8 / 16.7 | 33.4 / 33.4 / 16.8 |

Reproduce with equivalent baseline/current Vite servers, separate `cacheDir` values when sharing node_modules, and `BASELINE_URL=... WORKSPACE_URL=... npm run test:performance`. This comparison covers existing canvas pan/zoom and floating chrome; it does not establish performance on real GPUs or arbitrarily large functional datasets. Focus clock notifications stay in its component subtree, share one interval and stop when no running Focus widgets are mounted.

## Intentional behavior and limits

Monthly recurrence uses the original calendar day and skips shorter months. Habit streaks count consecutive scheduled dates and allow today to remain unfinished. Kanban column deletion reassigns tasks to another column or leaves recoverable unassigned tasks. Bindings are local to a board: same-board copies retain external sources, copies of multiple selected objects remap internal sources, and cross-board transfers detach external bindings. Archive imports preserve missing bindings and remap present sources.

Real-device GPU behavior, actual third-party playback and exhaustive assistive-technology coverage remain unverified. Generalized functional connections, Flashcards, LaTeX, Code and advanced templates remain deferred.
