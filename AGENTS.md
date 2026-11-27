# Project rules

- Preserve user data, legacy archives, boards, media and Content Studio. Read DESIGN.md; open docs/design-reference.md only for affected interactions.
- Widget contracts and bindings: docs/widgets.md. Release and efficiency rules: docs/development.md. Current validation: PROGRESS.md.
- Primary owns architecture, persistence, migrations and integration. Define contracts before delegation; give narrow tasks and exclusive paths. At most two workers, no nested agents or repeated exploration/builds. Delegate only when cheaper. Reusable profiles are in .codex/.
- Use concise English for technical documentation, code comments, commits and PRs. Preserve localization, user content and third-party skills.
- Load apple-design, impeccable or animation-performance only when relevant, never all by default.
- Keep AGENTS.md under 150 words, DESIGN.md focused and PROGRESS.md limited to the current release. Archive old release notes.
- Run focused checks, production build and check:paths; report actual results and unverified behavior. Never commit authentication files or secrets.
