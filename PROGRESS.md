# Workspace 0.6.6

- Replaced dense chrome with shared transparent glass tokens, bounded blur, edge reflections and solid accessibility/unsupported-browser fallbacks in both themes.
- Extended one continuous sidebar Morph highlight to user boards and Trash. Menus anchor to panel boundaries with a 12 px gap and viewport constraints.
- Added Instagram, Twitch, Telegram, VK and custom platform creation, rename and retirement without project loss. Formats are independent; categories suggest saved values. Archives preserve catalogs and remap conflicting IDs; legacy archives remain readable.
- Compacted media cards with full-width 16:9 previews, focus/hover actions and a responsive glass viewer. YouTube uses its official API, origin Referer, explicit autoplay, error handling and a startup timeout; provider controls remain unobstructed.
- Checked both themes over artwork, Morph pointer/keyboard behavior, menu geometry at 1440/640/390 px, custom platform changes, project persistence, category suggestions, archive round trip/collision remapping and a version 1 archive without a catalog. Checked media layout, keyboard actions, narrow viewer and contrast fallback in Chromium 156.
- Actual YouTube network requests were attempted without mocks: the environment proxy returned HTTP 403 for the API. Verified iframe Referer/autoplay parameters and the unavailable state with the original link. Successful playback could not be verified in this environment.
- One focused comparison against main 46c6b56: 180 cards / 179 connections, 1440 × 900, headless Chromium 156, 300 pan/zoom frames per theme with the first 61 excluded. Frame interval p95: main 33.4 ms, 0.6.6 33.3 ms in both themes (single samples, not a general performance claim).
- Production build and check:paths passed. Rollup reported only dependency comment-annotation warnings from Zod.

# Workspace 0.6.5

- Added Graphite and Light themes, five saved accent choices and shared CSS tokens. Centered the controls in the 58 px tool settings rail and refined the glass surfaces.
- Added persistent Trash with multiselect, previews, restore, undo and confirmed permanent deletion. Archives include trashed boards, and Workspace can still import version 1 archives.
- Localized Workspace in Russian and English, including keyboard shortcuts, editors, Content Studio and settings. Language changes apply immediately and persist locally.
- Added an editable Welcome Board for new local workspaces and a settings action to open, restore or recreate it.
- Verified both themes, toolbar alignment, preferences, board deletion and recovery, Studio references, archive compatibility, localization and Welcome Board interactions in Chromium 156. The production build and path casing check passed.
- Measured pan and zoom at 1440 × 900 with 180 cards and 179 connections in headless Chromium. Across four measured runs after warm-up, p95 frame intervals were 16.7 ms on main and 16.7–16.8 ms in both 0.6.5 themes.

# Workspace 0.6.4

- Matched the left tool settings rail to the collapsed sidebar and retained both horizontal placements.
- Removed Inbox and Library navigation. Existing Inbox materials, IDs and relationships survive local migration and archive restore.
- Added board selection and context actions on Home and creation menus in Studio. Preserved native text editing and Studio drag handles.
- Verified the affected flows in Chromium, including both rails at 58 px on the same axis with 22 px corners. Ran the production build and path casing check.
