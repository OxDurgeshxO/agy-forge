# agy-forge

> Cross-platform CLI for Antigravity skill/MCP tooling. Zero third-party deps.

## Install

```bash
cd agy-forge
node bin/agy-forge.mjs --help   # run directly

# Or link globally (approved via "go all stages"):
npm link
agy-forge --help
```

## Commands

```bash
agy-forge doctor [--json]
# Check environment: Node.js ≥20, agy path, harness.mjs presence

agy-forge skill lint [<dir>] [--json]
# Validate SKILL.md files for required frontmatter + tier

agy-forge skill scaffold <name> --desc "..." [--dry-run] [--json]
# Create new skill directory from template

agy-forge mcp test --cmd "node src/mcp/server.mjs" [--timeout 5000] [--json]
# Spawn MCP server and test initialize handshake
```

## Tests

```bash
node --test tests/cli.test.mjs
# 8/8 pass ✅
```

## Design

- **Zero deps**: only `node:util.parseArgs`, `node:child_process`, `node:fs/promises`
- **Cross-platform**: works on Windows, macOS, Linux
- **JSON output**: all commands support `--json` for machine-readable output
- **Exit codes**: 0 = success, 1 = failure, 2 = usage error
