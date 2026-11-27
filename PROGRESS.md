# Workspace 0.6

## Plan

1. Recognize links, load official embeds on demand, and include static previews and metadata in existing workflows.
2. Refine the tools rail, previews, object actions, board navigation and Inbox.
3. Build Content Studio around structured projects and linked reference boards.

## Stage 1

- Recognize YouTube watch, short and Shorts URLs, Pinterest public pins, Vimeo, Spotify, SoundCloud, Figma, public GitHub repositories and direct image URLs.
- Added paste, add-menu and conversion paths. Official frames load after an explicit action and can open inline or in a full-size viewer. The original link stays available throughout.
- Cached public metadata appears in search and archives. Exports capture the static preview and omit the player frame. Converting an existing link preserves its card ID and works with undo/redo.

The production build and Chromium scenarios passed, including lazy loading of official frame URLs, blocked source fallback, conversion, search, PNG export, archive restore and reload. The browser scenarios use controlled provider responses. GitHub, Pinterest, Vimeo metadata and Spotify endpoints also responded to direct network checks. The test environment blocked the YouTube metadata request at its network boundary.

## Stage 2

- Redesigned the left tool-settings position as a compact rail with a right-opening option menu, swatches and numeric controls.
- Space opens a selected media item or document on a tap. Holding Space and dragging pans the board. Right-click and Shift+F10 open the shared object actions with Morph Highlight.
- Inbox uses the canvas and existing card types. Copying a material to another board makes an independent item. Moving preserves its ID unless the target already uses that ID. Undo or redo from the originating board updates both sides. Favorites and board cameras persist, and window navigation supports back and forward.

Chromium confirmed preview versus pan, the rail and popup position, keyboard and mouse context actions, transfers with stable IDs, undo/redo, favorites, Inbox and navigation through cards and boards. TypeScript/Vite build and path check passed.

## Stage 3

- Added Content Studio with project overview, idea bank, filters, production Kanban, and a monthly publication calendar. Four project templates supply format-specific checklists.
- Projects reuse the rich-text editor for three script sections. Storyboard scenes can be reordered by drag or keyboard-accessible buttons, and reuse images and video from a linked reference board. Ideas preserve their materials when promoted to projects.
- Studio has content undo/redo. Global search opens matching projects, and archives restore projects with remapped reference boards and their original media. Existing workspace records without studio data load with an empty studio.

Chromium passed idea conversion, script editing, scene media and ordering, tasks, Kanban, calendar, global search, reference boards, reload, and archive recovery. The package and lockfile are set to 0.6.0. The local Firefox process could not start in the sandboxed graphics environment, and the CI browser installation failed before the test ran. The Firefox smoke scenario remains available in the manual workflow and in `scripts/firefox-smoke.mjs`.

The final local Chromium benchmark used 600 cards and 599 connections. It recorded 9 of 240 frame intervals over 25 ms in 0.6 versus 68 in 0.5. This is one scripted measurement.

# Workspace 0.5

## Plan

1. Tool settings, shared selection menus and Windows compatibility.
2. Local media, image editing and link previews.
3. Productivity tools.
4. Export, backup, restore and preferences.

## Stage 1

- Added a shared spring-driven Glass Select for drawing, image and text formatting controls. Dock highlights stay active while settings suppress the text hints.
- Settings can dock below the sidebar, below the top bar or above the dock. The preference persists locally. Drag previews, keyboard placement, reduced motion and short-window fallback are available.
- Renamed the React artwork module to `ArtworkView.tsx`, added a case-insensitive path check and a Windows/Linux build workflow, and set the package version to 0.5.0.

TypeScript/Vite build, path check and Chromium scenarios passed. Scenarios covered three placements, persistence through reload and resize, menus facing toward open space, keyboard navigation, sidebar expansion and reduced motion. Windows CI runs on the GitHub workflow.

## Stage 2

- Added local audio and video cards with playback, seek and mute controls and local PDFs with page navigation, zoom and a full-size reader.
- Added draggable image crop handles, keyboard adjustment and an annotation layer that can be edited or removed by stroke. Crop and rotation preserve the original media and its download link.
- Link cards use available metadata and an optional preview image. When a site blocks cross-origin access, the card retains its hostname and original URL.

The build and Chromium scenarios passed. Covered native picking, drops, playback and seeking, lazy PDF loading, page navigation and zoom, exact source bytes, crop and rotation, annotation editing, undo/redo, reload, and both outcomes of the metadata request using controlled browser fixtures.

## Stage 3

- Added global search, keyboard navigation and a shortcut reference. Search includes board names, note and document text, table cells, file names and the beginning of text attachments. Choosing a result reveals cards inside collapsed columns.
- Added alignment, distribution and optional snapping to nearby centers and edges. Alt bypasses snapping during a drag.
- Linked notes keep one canonical source in IndexedDB. Copy a note as linked from its card menu and paste it on another board. Local history restores shared content without replacing newer edits from another board.
- Added two starter templates and custom templates that preserve an independent snapshot, including nested boards.

The build and Chromium scenarios passed. Covered cross-board navigation, text attachment and table search, column reveal, guides and snap settings, alignment and distribution, canonical storage for linked copies, undo/redo, reload, and board creation from both template types.

## Stage 4

- Added board and selection export to PNG and single-page PDF. Exports use canvas bounds and retain rendered images, annotations and connections.
- Added versioned ZIP archives with original asset bytes and SHA-256 integrity checks. Archives include boards, cameras, relationships, shared notes, templates and preferences.
- The restore dialog validates an archive before it can add copies. A single IndexedDB transaction writes the imported boards and cameras. Conflicting identifiers are remapped so existing content is preserved.
- Application settings expose tool settings placement, object snapping, local storage usage, download and restore.

Chromium verified PNG dimensions and image pixels, PDF page dimensions, exact asset bytes, malformed archives and version rejection, a corrupted asset with unchanged length, and optional preference restore. A simulated IndexedDB write failure rolled back the import. Existing data and cameras survived a successful restore and reload.

## Final verification

- The production build, case-insensitive path check and Chromium scenarios for all four stages passed. The path check detected a deliberate collision. Re-ran existing canvas, column, nested board, drawing, rich text, document and table scenarios, plus legacy camera migration and reduced motion.
- With 600 cards and 599 connections, the final local Chromium wheel benchmark recorded 50 of 240 frame intervals over 25 ms in 0.5 and 65 in 0.4. Both builds had p95 between 33.3 and 33.4 ms across four runs.
- All four stages are implemented. The archive limit is 512 MB of uncompressed data. Search indexes names and supported text content, including the first 256 KB of plain-text attachments. Link preview availability depends on the source site's cross-origin policy.

# Workspace 0.4

## Plan

1. Full-window canvas and camera compatibility, connection snapping, shared vertical highlight.
2. Explicit membership, containers, object operations and board hierarchy.
3. Creative tools.
4. Extended content when the earlier stages are complete.

## Stage 1

- Full-window canvas on board routes. The home workspace retains its original margins.
- Legacy camera offsets are translated from the old sidebar and header origin. New records identify the full-window viewport.
- The connection preview follows the cursor, snaps after a continuous hover, and accepts release before snapping.
- The add menu and sidebar use the same vertical leading and trailing springs and cached row coordinates.

TypeScript/Vite build passed. Chromium confirmed full-window input, preserved legacy camera position and subsequent reload, menu highlight stretching, delayed snap with reset, release before snapping and undo, and rapid sidebar target changes.

## Stage 2

- Added explicit parent membership, vertical column layout and insertion, sections, groups, locking, layering, deep duplication and canvas clipboard copying.
- Nested boards have independent IDs and cameras. Breadcrumbs follow the parent chain. Detaching a board preserves it in the board list and can be undone from its parent.
- Container removal releases the contents to the next parent or onto the canvas. Movement visits each descendant once.

Chromium confirmed column insertion and ordering, resizing, collapsing, moving and releasing contents, section membership, locking and color, grouping and ungrouping, clipboard copying, layer order, nested navigation with camera restoration, reversible detachment, and reload. TypeScript/Vite build passed.

## Stage 3

- Added a brush, translucent marker and whole-stroke eraser. Drawings remain selectable, movable and deletable canvas objects.
- Added five resizable shapes and free lines with optional dashes and arrowheads. Drawing and shape controls set the stroke color and width. Shapes can have a transparent or colored fill.
- Added palette cards with editable HEX values and one-click copying.

Chromium confirmed brush, marker opacity, eraser and undo/redo, moving strokes, five shapes, proportional circle resizing, art style undo, dashed arrows, palette editing and copying, and reload. TypeScript/Vite build passed.

## Stage 4

- Added optional rich formatting to inline notes and a full-size editor for document cards. The editor loads on demand and stores structured content with a plain-text fallback.
- Added editable tables with row and column insertion and removal and adjustable column widths.
- Added attachments from the file picker and drag and drop. File cards show original filename, type and size and download the stored data.
- Added nondestructive image crop, quarter-turn rotation and aspect-ratio controls. The image card can download the unchanged source.

Chromium confirmed rich formatting, link and color persistence, document save and cancel, table edits and sizing, file picker and mixed file drops, exact source bytes before and after reload, image crop and rotation, and undo/redo. TypeScript/Vite build passed.

## Final verification

- Ran all four stage scenarios and the 0.3.1 regression suite against the production build in Chromium. Verified existing card types, paste and drops under zoom, old camera persistence, navigation motion with reduced motion enabled, and IndexedDB reload.
- Verified nested groups with a column, one translation per descendant, ungroup undo and reload. The Smart Snap timer confirms the hovered object before attaching. The add menu exposes more rows on desktop and scrolls on short windows.
- The first large-board run exposed excess slow frames. Separated the frequently changing minimap viewport outline from its static card and connection drawing. On the final Chromium run with 600 cards and 599 connections, 37 of 240 frame intervals exceeded 25 ms in 0.4 versus 42 in 0.3.1. Both builds had p95 intervals between 16.7 and 33.4 ms across four runs. This measures a local scripted wheel workload.

All four stages are implemented. The eraser works on whole strokes. Image crop is set with percentage fields. The editor supports text and basic table editing within the requested scope.
