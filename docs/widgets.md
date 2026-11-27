# Widget contracts

`src/widgets.ts` defines the six widget kinds, a discriminated `WidgetData` union, defaults. `src/widgetSchema.ts` defines archive validation and loads with the archive module. `Card.widget` stores data; `Card.kind` must match `widget.type`. Coordinates, dimensions, parentage, stable identity and visual arrows remain regular card properties. Widget components render and configure data separately through `onChange(data)`; Canvas applies one existing history transaction per mutation.

Bindings are board-local card IDs: Progress consumes checklist tasks; Analytics reads labels and numeric values from the first two table columns. Blank and nonnumeric rows are omitted. Missing sources are visible and never crash rendering. General functional connections remain deferred. `remapWidget` clones data and rewrites bindings for copies; cross-board transfer clears external bindings. Duplication, clipboard, templates and nested branches reuse cloneObjects. Archive restore copies card and connection IDs and remaps bindings and containers without changing saved content.

Focus stores elapsed seconds plus an optional start timestamp in milliseconds. Clock ticks must update the widget subtree only, stop when unused and recover elapsed time after a reload or background throttling. Session history is saved in widget data. Planner and Habits use local ISO calendar dates to avoid UTC day changes.

Existing IndexedDB storage, history, containers, templates, Trash and asset-aware archive encoding carry widget data unchanged. Archive validation rejects mismatched or malformed widget payloads. Version 1/2 archives remain accepted; legacy left tool-panel preference migrates to right. Flashcards, LaTeX, Code, advanced templates and generalized connections are deferred.

Calendar helpers live in `widgetDates.ts`. Monthly events occur on their original day and skip shorter months; recurring completion is stored per occurrence. Habits count consecutive scheduled dates, with today allowed to remain incomplete until the day ends.
