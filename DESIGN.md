# Workspace

A compact visual workspace for boards and Content Studio. Preserve saved content and established direct manipulation.

- Graphite and Light share semantic tokens; accent marks focus, selection and primary actions. Uploaded artwork keeps its colors.
- Floating chrome uses transparent Liquid Glass, a fine rim and soft shadows. Navigation and Toolbox use independent 58/232 px rails with 22 px corners and 12 px gaps. Expansion never changes canvas geometry or camera.
- Reuse Glass Select, Morph highlights and interruptible spring primitives. Respect reduced motion. Keep camera and clock animation outside full-canvas React updates.
- Basic canvas tools stay in the bottom dock. Functional widgets live in Toolbox. Tool settings dock top/bottom or centered at the right edge, with inward popups.
- Cards remain directly editable, resizable and composable in containers. Internal widget controls retain native keyboard and pointer interaction; headers remain draggable.
- Store user data locally and validate archives. Copying must remap internal references. Missing bindings are safe and visible. Never replace user content when changing locale.

Read [interaction details](docs/design-reference.md) only for affected existing behavior. Read [widget contracts](docs/widgets.md) for widget work, and [development rules](docs/development.md) for delivery.
