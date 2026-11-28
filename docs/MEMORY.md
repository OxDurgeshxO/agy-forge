# MEMORY — agy-forge
## Session Snapshot (2026-11-28)
- Fixed CRLF `\r?\n` frontmatter bug in `skill-lint.mjs` that previously failed 82/82 skills on Windows.
- Fixed wrong `harness.mjs` path in `doctor.mjs` (`skill-orchestrator/scripts/` -> `enterprise-harness/`).
- Upgraded `mcp-test.mjs` to test `initialize`, `notifications/initialized`, `tools/list`, and non-JSON stdout lines.
- Zero external npm dependencies (`ADR` via `ponytail` Rung 3: Node built-in `parseArgs`).
