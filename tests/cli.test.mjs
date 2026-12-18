/**
 * tests/cli.test.mjs
 * agy-forge CLI unit & subprocess integration tests — zero third-party deps.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';

const exec = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(__dirname, '..', 'bin', 'agy-forge.mjs');
const MOCK_MCP = path.join(__dirname, 'fixtures', 'mock-mcp-server.mjs');
const STARFORGE = path.join(__dirname, '..', '..', 'antigravity-starforge-mcp', 'dist', 'server.mjs');

async function run(...args) {
  return runWithEnv({}, ...args);
}

async function runWithEnv(extraEnv, ...args) {
  try {
    const r = await exec('node', [CLI, ...args], {
      env: { ...process.env, STARFORGE_MOCK: '1', ...extraEnv }
    });
    return { code: 0, stdout: r.stdout, stderr: r.stderr };
  } catch (e) {
    return { code: e.code ?? 1, stdout: e.stdout ?? '', stderr: e.stderr ?? '' };
  }
}

describe('agy-forge basics', () => {
  it('--help exits 0 and documents all subcommands', async () => {
    const r = await run('--help');
    assert.equal(r.code, 0);
    assert.ok(r.stdout.includes('doctor'));
    assert.ok(r.stdout.includes('skill lint'));
    assert.ok(r.stdout.includes('mcp test'));
  });

  it('--version exits 0 with semver', async () => {
    const r = await run('--version');
    assert.equal(r.code, 0);
    assert.match(r.stdout.trim(), /^\d+\.\d+\.\d+$/);
  });

  it('exits 2 on unknown command', async () => {
    const r = await run('doesnotexist');
    assert.equal(r.code, 2);
  });
});

describe('agy-forge doctor', () => {
  it('returns valid JSON and verifies harness.mjs + rule budget', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'agy-doctor-'));
    try {
      const configRoot = path.join(tmp, 'config');
      const mcpRoot = path.join(tmp, 'mcp');
      await fs.mkdir(path.join(configRoot, 'skills', 'enterprise-harness'), { recursive: true });
      await fs.mkdir(path.join(configRoot, 'rules'), { recursive: true });
      await fs.mkdir(path.join(mcpRoot, 'demo-server'), { recursive: true });
      await fs.writeFile(path.join(configRoot, 'skills', 'enterprise-harness', 'harness.mjs'), '// stub\n', 'utf8');
      await fs.writeFile(path.join(configRoot, 'rules', 'always-on.md'), '# Rule\nKeep replies concise.\n', 'utf8');
      await fs.writeFile(path.join(configRoot, 'hooks.json'), '{}\n', 'utf8');
      await fs.writeFile(path.join(mcpRoot, 'demo-server', 'instructions.md'), '# Demo\n', 'utf8');

      const r = await runWithEnv(
        {
          AGY_CONFIG_ROOT: configRoot,
          AGY_MCP_ROOT: mcpRoot,
          AGY_BIN: process.execPath
        },
        'doctor',
        '--json'
      );
      const parsed = JSON.parse(r.stdout);
      assert.equal(r.code, 0, `doctor exited ${r.code}: ${r.stdout}`);
      assert.equal(parsed.ok, true, `doctor failed: ${r.stdout}`);
      const harnessCheck = parsed.checks.find((c) => c.name === 'harness.mjs');
      assert.equal(harnessCheck?.ok, true);
      const rulesCheck = parsed.checks.find((c) => c.name === 'alwaysOnRuleTokens');
      assert.equal(rulesCheck?.ok, true);
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });
});

describe('agy-forge skill lint & scaffold', () => {
  it('lints CRLF Tier-1 SKILL.md cleanly and flags dangling references', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'agy-lint-'));
    try {
      const okDir = path.join(tmp, 'good-skill');
      await fs.mkdir(okDir, { recursive: true });
      await fs.writeFile(
        path.join(okDir, 'SKILL.md'),
        '---\r\nname: good-skill\r\ndescription: Valid skill\r\nload_tier: S\r\ntriggers:\r\n  - "good"\r\nnegative_triggers:\r\n  - "bad"\r\nlast_verified: 2026-11-28\r\n---\r\n\r\n# Good Skill\r\nEnough body text here to satisfy length check cleanly.\r\n',
        'utf8'
      );
      const okRes = await run('skill', 'lint', okDir, '--json');
      assert.equal(okRes.code, 0, okRes.stdout);
      assert.equal(JSON.parse(okRes.stdout).ok, true);

      const badDir = path.join(tmp, 'bad-skill');
      await fs.mkdir(badDir, { recursive: true });
      await fs.writeFile(
        path.join(badDir, 'SKILL.md'),
        '---\nname: bad-skill\ndescription: Broken ref\nload_tier: S\ntriggers:\n  - "x"\nnegative_triggers:\n  - "y"\nlast_verified: 2026-11-28\n---\n\nSee references/missing.md for details about this skill.\n',
        'utf8'
      );
      const badRes = await run('skill', 'lint', badDir, '--json');
      assert.equal(badRes.code, 1);
      assert.ok(badRes.stdout.includes('Dangling reference path'));
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  it('--dry-run creates zero files and outputs valid JSON', async () => {
    const r = await run('skill', 'scaffold', 'demo-check', '--desc', 'Demo', '--dry-run', '--json');
    assert.equal(r.code, 0);
    const parsed = JSON.parse(r.stdout);
    assert.equal(parsed.dryRun, true);
  });
});

describe('agy-forge mcp test', () => {
  it('validates initialize + tools/list on mock MCP stdio server', async () => {
    const targetServer =
      process.env.AGY_STARFORGE_TEST === '1' && existsSync(STARFORGE) ? STARFORGE : MOCK_MCP;
    const expectedTools = targetServer === STARFORGE ? 7 : 2;
    const r = await run('mcp', 'test', '--cmd', `node "${targetServer}"`, '--timeout', '8000', '--json');
    assert.equal(r.code, 0, `${r.stdout}\n${r.stderr}`);
    const parsed = JSON.parse(r.stdout);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.toolsCount, expectedTools);
    assert.equal(parsed.nonJsonLines.length, 0);
  });

  it('fails gracefully with exit 1 on missing script', async () => {
    const r = await run('mcp', 'test', '--cmd', 'node ./nonexistent-server.mjs', '--timeout', '2000', '--json');
    assert.equal(r.code, 1);
    assert.equal(JSON.parse(r.stdout).ok, false);
  });
});
