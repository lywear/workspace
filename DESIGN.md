# Workspace

Workspace is a desktop tool for organising personal boards. Graphite surfaces and the board content set the hierarchy. Keep navigation compact, place the board title in the top bar, and use the home page for recent boards and board creation.

## Visual system

- Use neutral graphite for the application shell and workspace. Use warm red only for destructive actions and errors. Keep uploaded artwork in its original colours.
- Use the system sans serif with the bundled Inter font as a fallback. Keep navigation and controls compact, with larger type reserved for page headings and board content.
- Use translucent graphite, a thin light rim and a soft shadow for floating controls and transient panels. Use solid, lightly bordered surfaces for canvas cards. Keep the grid subtle and the selection border visible.
- Show board previews using saved card positions, connections and images. The supplied architectural image is the existing generated artwork from the demo board.

## Motion

The sidebar width, chevron rotation, label cascade and navigation highlight adapt [Sidebar Collapse](https://designbookmark.com/motion-src/sidebar-collapse/index.html). The toolbar uses one [Morph Tooltip](https://designbookmark.com/motion-src/morph-tooltip/index.html) with independent leading and trailing springs, directional labels and a sprung tail.

[DesignBookmark’s shared integrator](https://designbookmark.com/motion-src/shared/motion.js) and the component stiffness and damping values are retained. Motion updates DOM styles directly and stops at rest. With reduced motion, spring targets are applied immediately.
