# Interaction reference

Workspace is a desktop tool for organising personal boards. Graphite surfaces and the board content set the hierarchy. Keep navigation compact, place the board title in the top bar, and use the home page for recent boards and board creation.

## Visual system

- Use graphite as the default theme. The light theme uses the same surface, text and interaction tokens. The selected accent applies to focus, active markers, selection and primary actions. Reserve warm red for destructive actions and errors. Keep uploaded artwork in its original colours.
- Use the system sans serif with the bundled Inter font as a fallback. Keep navigation and controls compact, with larger type reserved for page headings and board content.
- Use translucent graphite, a thin light rim and a soft shadow for floating controls and transient panels. Use solid, lightly bordered surfaces for canvas cards. Keep the grid subtle and the selection border visible.
- Show board previews using saved card positions, connections and images. The supplied architectural image is the existing generated artwork from the demo board.

## Floating chrome

The top bar, navigation panel and tool dock share a translucent base tint, a directional reflection, a fine rim and two soft shadows. The canvas chrome uses static layers so camera motion can reuse them. The top bar spans the window with 14 px side insets. The navigation panel sits below it, with a 58 px icon rail that expands to 232 px. A long board list scrolls inside the panel.

The workspace background continues behind the chrome. The canvas uses the whole window. The sidebar, header and dock float above it, so opening or pinning navigation leaves the camera and cards in place. The chrome keeps a low-density tint (40% on the primary surfaces), a bounded 10 px backdrop blur and directional edge reflections during camera movement. Shared theme tokens control tint, sampling and depth. Menus use a slightly stronger tint for reading. Unsupported backdrop filters, reduced transparency and increased contrast use solid surfaces without blur. Panning translates the grid layer, and zoom updates its dot spacing. The minimap updates its viewport outline on a separate layer so camera motion can reuse the drawing of cards and connections. The home layout reserves space for the expanded sidebar at all times.

Hover opens the panel, and pointer exit gives a 200 ms grace period before closing. Keyboard focus and the navigation button provide access by keyboard and touch. The pin and open board menus keep the panel expanded. Pinning lasts until the page is reloaded.

## Dock and card actions

The dock groups navigation, card creation, drawing, organization, connections and undo/redo. The add menu opens from its trigger and groups text, materials, organization and color. Notes, stickies, checklists, links and tables start an inline draft. Image and attachment actions open the system file picker.

Tool settings can dock above the toolbar, below the top bar, or as a 58 px icon rail below the sidebar. The left rail shares the sidebar’s width, corner radius and center line. It opens option lists to the right and puts compact labels below its controls. The grip follows the pointer and previews the destination. The placement springs settle independently from canvas movement. A narrow workspace falls back to the bottom position and retains the user's preferred edge. Opening settings suppresses the toolbar's text hints while preserving its button highlight.

Option menus share Glass Select. The popup follows the trigger and opens toward available space. The selected option has a checkmark, and the shared vertical Morph highlight follows pointer or keyboard focus. Escape closes the list and returns focus to the trigger. Menus keep 12 px from the outer edge of their parent panel: the left settings rail opens to its right, the bottom dock opens upward, and the top bar menu opens below the bar. Menus clamp their size and position to the viewport.

A single selected card has a screen-space action bar. It stays within the visible workspace and releases input during a drag. Notes, sticky notes and checklists support muted color presets. Images and links retain their original surfaces.

## Organization

Columns lay out their members vertically and show the insertion position while a card moves. Sections keep a free arrangement. A group can include columns, sections and other groups in the same area. Moving the group translates each member once. Container membership is explicit, and removing a container releases its members. Nested board tiles show a preview and open on double-click. Breadcrumbs return to the parent camera. Removing a nested tile releases its board into the board list.

## Creative tools

Keep brush, marker, eraser, vector shapes and free lines in the dock. Show relevant stroke and fill settings above it. Drawings, shapes and free lines use transparent canvas surfaces. The eraser removes complete strokes. Selected objects use the existing actions bar and resize handles. Palette cards show the swatch with its uppercase HEX value and copy the color when pressed.

## Extended content

Notes start with a plain text field. The formatting action reveals block styles, inline marks and link and color controls within the card. Documents share the same editing controls in a full-size dialog and show a text preview on the board. Save or cancel a document as one drafting session.

Tables use compact cells with inline controls for rows, columns and column widths. Attachments show their original filename, type and size. Audio and video cards have inline playback and seek controls. PDF cards open a dedicated reader with a page field, zoom and an expanded view. The PDF engine and its rendering assets load when the reader opens.

Image editing shows the source underneath a movable crop frame and eight resize handles. Annotation strokes are stored in source coordinates and remain individually editable after a crop or rotation. Original files stay available for download. Link previews use metadata supplied by sites that allow browser requests. The hostname and working link are visible when the metadata is unavailable.

Recognized internet content has a static preview, provider label, and a permanent link to the original. Only an explicit play or expand action mounts a provider frame. Compact metadata remains draggable while a player has focus. Media previews span the card width; video uses 16:9. Secondary actions appear on hover and keyboard focus, and stay visible for touch. Small playback areas open the responsive glass viewer. YouTube uses the official IFrame API after an explicit action, preserves the origin Referer, allows autoplay and leaves the official controls and branding unobstructed. API errors and startup timeout show an unavailable message with access to the original. GitHub cards present the repository description, language and stars when the public API responds. Exports use the static preview.

## Direct interaction

Double-click card content to edit it in place. Fields grow with the draft, and Enter inserts a checklist item. Clicking outside or moving focus outside commits one history entry. Escape discards the draft. Manual resizing is available when editing is closed.

Image drops are placed at the drop point. Clipboard images, URLs and text are placed at the pointer or camera center. Text fields retain the browser’s paste and text undo behavior. Selection ports draw a free preview. After 220 ms continuously over a destination card the preview snaps to it. Releasing over a valid card connects immediately. Connections created with the toolbar retain the existing automatic anchors.

## Motion

The sidebar width, label cascade and navigation highlight adapt [Sidebar Collapse](https://designbookmark.com/motion-src/sidebar-collapse/index.html). Labels follow the current spring width, and rows and controls keep their anchors throughout a reversal. A single vertical highlight follows pointer or keyboard focus across navigation, user boards and Trash and returns to the active row. Nested scrolling and changes to the board list update its geometry without replacing the spring. It shares the leading and trailing spring pairs of Morph Tooltip with the add menu. The active row keeps its own marker. The toolbar uses one [Morph Tooltip](https://designbookmark.com/motion-src/morph-tooltip/index.html) with independent leading and trailing springs, directional labels and a sprung tail. The add menu and contextual actions use an interruptible spring for opacity and transform.

[DesignBookmark’s shared integrator](https://designbookmark.com/motion-src/shared/motion.js) and the component stiffness and damping values are retained. Motion updates DOM styles directly and stops at rest. With reduced motion, spring targets are applied immediately.

## Productivity

Search is available from the top bar and with Ctrl or Command plus K. Results show the card type, board and a short excerpt. Selecting a card centers it and opens the enclosing column when needed. The shortcuts dialog keeps canvas commands discoverable without intercepting typing.

During object movement, show a thin guide between aligned edges or centers. Hold Alt to move freely, or turn off snapping in the board menu. Multi-selection actions offer alignment and equal spacing. Linked note instances share title and text while retaining their own placement and styling. Saving a board as a template captures a reusable, independent snapshot.

Right-click or Shift+F10 opens the object actions. A short Space press previews selected media or a document. Holding Space during a pointer gesture pans. The home page supports marquee and modifier selection. Double-click opens a board, and right-click opens board actions or board creation on empty space. Favorites are listed first in navigation and recent boards. Back and forward return to the saved camera of the corresponding board.

## Data management

The board and selection menus export the visible arrangement as PNG or a single-page PDF. Capture the work in canvas coordinates and omit selection handles and controls. The application settings show local storage usage and provide the panel placement and snapping preferences. Workspace archives include the original media, document content, nested boards, connections, templates, shared note sources and saved cameras. Validate the archive and show its contents before restoring independent copies. Existing boards and preferences remain available. Applying the archive's preferences is optional.

Trash is a permanent row below the board list. Its gallery uses the same previews, selection rectangle and context menu as Home and displays the deletion date. Board deletion moves each selected board and its attached descendants into a recoverable group. The notification and the workspace Ctrl/Command + Z restore the last group. The canvas and text fields keep their own undo. Permanent removal and emptying Trash require confirmation.

Trashed boards keep their original IDs, nesting, camera, media and shared note links. References remain associated while a board is in Trash. Restoring the board makes existing Studio references available again and preserves later project edits. Archives include Trash groups and remap their IDs when restoring copies.

## Language

Settings switch the system interface between Russian and English immediately and store the choice locally. Dates, numbers and built-in options use the selected locale. Names and content stored on boards, in templates and in Studio retain their saved text.

## First launch

A new local workspace starts on the Welcome Board. It uses ordinary editable cards and connections to demonstrate panning, moving cards, drawing, text editing, images, documents, tables and links. The initial canvas fits the composition. The board uses the current language when created and its text is saved as board content.

Settings open an existing Welcome Board, restore it from Trash, or create one when it is absent. Existing workspaces receive a Welcome Board only through Settings.

## Content Studio

The Studio overview prioritizes current projects, upcoming publications and recent materials. The idea bank and production views share project filters. Status changes are available from the project as well as by dragging between Kanban columns. Project details contain script, storyboard, material and task tabs, with linked reference boards using the regular canvas. Calendar dates are optional. Right-click empty space in Projects or the Idea Bank to create the corresponding item.


Studio supports TikTok, YouTube, Instagram, Twitch, Telegram, VK and named custom platforms. Platform IDs are independent from labels and project formats. Removing a custom platform retires it from new-project choices while preserving existing projects, its name and filter option. Archives carry the optional platform catalog; restoring copies remaps conflicting custom IDs with project references. Archives without a catalog remain supported. Categories remain free text with suggestions from previously used values.
