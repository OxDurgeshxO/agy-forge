# ARCHITECTURE — agy-forge
Zero-dependency Native ESM CLI (`node:util.parseArgs`, `node:child_process`, `node:fs/promises`).
- `bin/agy-forge.mjs`: argument router (`0` ok, `1` failure, `2` usage error).
- `src/doctor.mjs`: environment and governance diagnostics.
- `src/skill-lint.mjs`: CRLF-safe frontmatter & reference checker aligned with `enterprise-harness`.
- `src/skill-scaffold.mjs`: idempotent skill template generator.
- `src/mcp-test.mjs`: `shell: false` quoted command parser & MCP stdio handshake validator.
