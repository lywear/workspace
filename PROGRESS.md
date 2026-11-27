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
