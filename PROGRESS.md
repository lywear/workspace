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

Verification: TypeScript/Vite build; Chromium confirmed full-window input, preserved legacy camera position and subsequent reload, menu highlight stretching, delayed snap with reset, release before snapping and undo, and rapid sidebar target changes.

## Stage 2

- Added explicit parent membership, vertical column layout and insertion, sections, groups, locking, layering, deep duplication and canvas clipboard copying.
- Nested boards have independent IDs and cameras. Breadcrumbs follow the parent chain. Detaching a board preserves it in the board list and can be undone from its parent.
- Container removal releases the contents to the next parent or onto the canvas. Movement visits each descendant once.

Verification: Chromium confirmed column insertion and ordering, resizing, collapsing, moving and releasing contents, section membership, locking and color, grouping and ungrouping, clipboard copying, layer order, nested navigation with camera restoration, reversible detachment, and reload. TypeScript/Vite build passed.

## Stage 3

- Added a brush, translucent marker and whole-stroke eraser. Drawings remain selectable, movable and deletable canvas objects.
- Added five resizable shapes and free lines with optional dashes and arrowheads. Drawing and shape controls set the stroke color and width. Shapes can have a transparent or colored fill.
- Added palette cards with editable HEX values and one-click copying.

Verification: Chromium confirmed brush, marker opacity, eraser and undo/redo, moving strokes, five shapes, proportional circle resizing, art style undo, dashed arrows, palette editing and copying, and reload. TypeScript/Vite build passed.

## Stage 4

- Added optional rich formatting to inline notes and a full-size editor for document cards. The editor loads on demand and stores structured content with a plain-text fallback.
- Added editable tables with row and column insertion and removal and adjustable column widths.
- Added attachments from the file picker and drag and drop. File cards show original filename, type and size and download the stored data.
- Added nondestructive image crop, quarter-turn rotation and aspect-ratio controls. The image card can download the unchanged source.

Verification: Chromium confirmed rich formatting, link and color persistence, document save and cancel, table edits and sizing, file picker and mixed file drops, exact source bytes before and after reload, image crop and rotation, and undo/redo. TypeScript/Vite build passed.
