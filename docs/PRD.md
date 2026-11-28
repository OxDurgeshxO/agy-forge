# PRD — agy-forge
Cross-platform zero-dependency Node.js CLI replacing `.ps1`/`.sh`/`.cmd` Antigravity helpers with deterministic `--json`, `--dry-run`, and `0`/`1`/`2` exit codes.
- `FR-001`: `doctor` verifies `node`, `git`, `gh`, `agy`, `harness.mjs`, `alwaysOnRuleTokens <= 4000`, Windows hook compatibility, and MCP doc coverage.
- `FR-002`: `skill lint` validates YAML frontmatter (CRLF-safe) and dangling references.
- `FR-003`: `skill scaffold` creates Tier-1 `SKILL.md` templates with `--dry-run`.
- `FR-004`: `mcp test` verifies stdio MCP initialize, `tools/list`, and clean stdout JSON.
