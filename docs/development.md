# Development and delivery

Start from current main. Primary: GPT-6.1 Sol, medium; UI: GPT-6.1 Terra, low; widgets: GPT-6.1 Sol, low; utility tasks: the cheapest capable supported model, low (configured fallback GPT-6 Luna). Repository Codex profiles are under .codex/. A running primary session cannot switch its model; project configuration applies to subsequent sessions. If a model is unavailable, use a supported alternative and report it.

Primary owns shared contracts, persistence, migrations, complex logic and integration. Define interfaces first. Delegate only bounded independent work with exclusive file ownership, at most two concurrent workers and no nested agents. Avoid redundant exploration, full builds and environment setup.

Implement and commit stages: architecture, shell/Toolbox, widgets, integration. Verify affected direct interactions, RU/EN, themes, accents, reduced motion, persistence, undo/redo, copies, containers, templates, Trash and archives in Chromium. Run one focused performance comparison against main, production build and check:paths. Repeat successful checks only after relevant changes. Use focused reusable regression scripts for data integrity.

Document actual results and remaining gaps in PROGRESS.md. Open a PR targeting main; do not merge or publish without instruction. Keep secrets out of Git. Do not trade data integrity, correctness or security for lower cost.

Validation commands and the latest measured limits are in [validation.md](validation.md). Keep Vite dependency caches separate for parallel baseline/current servers that share node_modules; run frame measurements without other browser tests.
