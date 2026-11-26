# Workspace

Workspace is a desktop tool for organising personal boards. Graphite surfaces and the board content set the hierarchy. Keep navigation compact, place the board title in the top bar, and use the home page for recent boards and board creation.

## Visual system

- Use neutral graphite for the application shell and workspace. Use warm red only for destructive actions and errors. Keep uploaded artwork in its original colours.
- Use the system sans serif with the bundled Inter font as a fallback. Keep navigation and controls compact, with larger type reserved for page headings and board content.
- Use translucent graphite, a thin light rim and a soft shadow for floating controls and transient panels. Use solid, lightly bordered surfaces for canvas cards. Keep the grid subtle and the selection border visible.
- Show board previews using saved card positions, connections and images. The supplied architectural image is the existing generated artwork from the demo board.

## Floating navigation

The sidebar sits 14 px from the top and left. Its 58 px icon rail expands to 232 px over the workspace, with its height set by the navigation and board list. The rail reserves a fixed gutter so expansion and pinning keep the viewport and camera stable. A long board list scrolls inside the panel.

Hover opens the panel, and pointer exit gives a 200 ms grace period before closing. Keyboard focus and the navigation button provide access by keyboard and touch. The pin and open board menus keep the panel expanded. Pinning lasts until the page is reloaded.

## Motion

The sidebar width, label cascade and navigation highlight adapt [Sidebar Collapse](https://designbookmark.com/motion-src/sidebar-collapse/index.html). The toolbar uses one [Morph Tooltip](https://designbookmark.com/motion-src/morph-tooltip/index.html) with independent leading and trailing springs, directional labels and a sprung tail.

[DesignBookmark’s shared integrator](https://designbookmark.com/motion-src/shared/motion.js) and the component stiffness and damping values are retained. Motion updates DOM styles directly and stops at rest. With reduced motion, spring targets are applied immediately.
