#!/usr/bin/env node
/**
 * bin/agy-forge.mjs
 * Cross-platform CLI for Antigravity skill/MCP tooling.
 * Zero third-party deps — uses node:util.parseArgs + native ESM.
 */
import { parseArgs } from 'node:util';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(await (await import('node:fs/promises')).readFile(
  path.join(__dirname, '..', 'package.json'), 'utf8'
));

const HELP = `
agy-forge v${pkg.version} — Antigravity skill/MCP CLI

Usage:
  agy-forge doctor [--root <dir>] [--json]
  agy-forge skill lint [<dir>] [--json]
  agy-forge skill scaffold <name> --desc "<desc>" [--dry-run] [--json]
  agy-forge mcp test --cmd "<cmd>" [--timeout <ms>] [--json]
  agy-forge --help | --version

Subcommands:
  doctor          Check environment (node version, agy path, harness)
  skill lint      Validate SKILL.md files for required frontmatter/fields
  skill scaffold  Create a new skill directory from template
  mcp test        Spawn an MCP server and test MCP initialize handshake

Options:
  --json          Output machine-readable JSON
  --dry-run       Simulate without writing files
  --help, -h      Show help
  --version, -v   Show version
`.trim();

const argv = process.argv.slice(2);

if (argv.length === 0 || argv[0] === '--help' || argv[0] === '-h') {
  console.log(HELP);
  process.exit(0);
}

if (argv[0] === '--version' || argv[0] === '-v') {
  console.log(pkg.version);
  process.exit(0);
}

const [subcmd, ...rest] = argv;

switch (subcmd) {
  case 'doctor': {
    const { doctor } = await import('../src/doctor.mjs');
    const { json, root } = parseArgs({
      args: rest,
      options: {
        json: { type: 'boolean', default: false },
        root: { type: 'string' }
      }
    }).values;
    await doctor({ json, configRoot: root });
    break;
  }
  case 'skill': {
    const [action, ...skillArgs] = rest;
    if (action === 'lint') {
      const { lint } = await import('../src/skill-lint.mjs');
      const { values, positionals } = parseArgs({
        args: skillArgs, options: { json: { type: 'boolean', default: false } }, allowPositionals: true
      });
      await lint({ dir: positionals[0], json: values.json });
    } else if (action === 'scaffold') {
      const { scaffold } = await import('../src/skill-scaffold.mjs');
      const { values, positionals } = parseArgs({
        args: skillArgs,
        options: {
          desc: { type: 'string' },
          'dry-run': { type: 'boolean', default: false },
          json: { type: 'boolean', default: false }
        },
        allowPositionals: true
      });
      await scaffold({ name: positionals[0], desc: values.desc, dryRun: values['dry-run'], json: values.json });
    } else {
      console.error(`Unknown skill action: ${action}. Use lint or scaffold.`);
      process.exit(2);
    }
    break;
  }
  case 'mcp': {
    const [action, ...mcpArgs] = rest;
    if (action === 'test') {
      const { mcpTest } = await import('../src/mcp-test.mjs');
      const { values } = parseArgs({
        args: mcpArgs,
        options: {
          cmd: { type: 'string' },
          timeout: { type: 'string', default: '5000' },
          json: { type: 'boolean', default: false }
        }
      });
      if (!values.cmd) { console.error('--cmd is required'); process.exit(2); }
      await mcpTest({ cmd: values.cmd, timeout: parseInt(values.timeout, 10), json: values.json });
    } else {
      console.error(`Unknown mcp action: ${action}. Use test.`);
      process.exit(2);
    }
    break;
  }
  default:
    console.error(`Unknown command: ${subcmd}\nRun agy-forge --help for usage.`);
    process.exit(2);
}
