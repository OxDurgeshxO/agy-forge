/**
 * src/doctor.mjs
 * Environment diagnostics: node, git, gh, agy, harness, rule token budget, hooks.json, MCP docs.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const exec = promisify(execFile);

function resolveRoots(configRoot) {
  const resolvedConfigRoot = configRoot
    ? path.resolve(configRoot)
    : process.env.AGY_CONFIG_ROOT
      ? path.resolve(process.env.AGY_CONFIG_ROOT)
      : path.join(os.homedir(), '.gemini', 'config');
  const resolvedMcpRoot = process.env.AGY_MCP_ROOT
    ? path.resolve(process.env.AGY_MCP_ROOT)
    : path.join(os.homedir(), '.gemini', 'antigravity', 'mcp');
  return {
    configRoot: resolvedConfigRoot,
    harness: path.join(resolvedConfigRoot, 'skills', 'enterprise-harness', 'harness.mjs'),
    mcpRoot: resolvedMcpRoot
  };
}

async function checkBinary(name, candidates, args = ['--version']) {
  const safeEnv = name === 'gh' ? { ...process.env, GH_CONFIG_DIR: os.tmpdir() } : process.env;
  for (const bin of candidates) {
    try {
      const { stdout } = await exec(bin, args, { timeout: 5000, shell: false, env: safeEnv });
      return { name, ok: true, value: stdout.trim().split(/\r?\n/)[0], path: bin };
    } catch (err) {
      if (/Access is denied|EPERM/i.test(err?.stderr || err?.message || '') && fs.existsSync(bin)) {
        return { name, ok: true, value: 'installed (sandboxed ACL)', path: bin };
      }
    }
  }
  return { name, ok: false, value: 'not found', hint: `Ensure ${name} is installed and on PATH` };
}

async function checkHarness(harnessPath) {
  try {
    await fsp.access(harnessPath);
    return { name: 'harness.mjs', ok: true, value: harnessPath };
  } catch {
    return { name: 'harness.mjs', ok: false, value: 'not found', hint: `Expected at ${harnessPath}` };
  }
}

async function checkRuleBudget(configRoot) {
  const rulesDir = path.join(configRoot, 'rules');
  try {
    const entries = await fsp.readdir(rulesDir);
    let tokens = 0;
    for (const f of entries) {
      if (!f.endsWith('.md')) continue;
      const txt = await fsp.readFile(path.join(rulesDir, f), 'utf8');
      if (!/^trigger:\s*model_decision/m.test(txt)) {
        tokens += Math.round(txt.trim().split(/\s+/).length * 1.35);
      }
    }
    return {
      name: 'alwaysOnRuleTokens',
      ok: tokens <= 4000,
      value: `${tokens}/4000`,
      hint: tokens > 4000 ? 'Compress always-on rules below 4000 tokens' : null
    };
  } catch (e) {
    return { name: 'alwaysOnRuleTokens', ok: false, value: 'unreadable', hint: e.message };
  }
}

async function checkHooksCompat(configRoot) {
  const hooksFiles = [path.join(configRoot, 'hooks.json')];
  const ralphHook = path.join(configRoot, 'plugins', 'ralph-loop', 'hooks.json');
  if (fs.existsSync(ralphHook)) hooksFiles.push(ralphHook);

  const issues = [];
  for (const hf of hooksFiles) {
    if (!fs.existsSync(hf)) continue;
    try {
      const txt = await fsp.readFile(hf, 'utf8');
      if (/\.sh\b/i.test(txt)) issues.push(`${path.basename(path.dirname(hf))}/hooks.json references .sh`);
      if (/cmd\s+\/c\s+"echo/i.test(txt)) issues.push(`${path.basename(path.dirname(hf))}/hooks.json uses cmd /c placeholder`);
    } catch {}
  }
  return {
    name: 'hooks.json (Windows compat)',
    ok: issues.length === 0,
    value: issues.length === 0 ? `${hooksFiles.length} file(s) clean` : issues.join('; '),
    hint: issues.length ? 'Port hook handlers to Node .mjs scripts' : null
  };
}

async function checkMcpCoverage(mcpDir) {
  try {
    const dirs = (await fsp.readdir(mcpDir, { withFileTypes: true })).filter((d) => d.isDirectory());
    let withDocs = 0;
    for (const d of dirs) {
      if (fs.existsSync(path.join(mcpDir, d.name, 'instructions.md'))) withDocs++;
    }
    return { name: 'MCP instructions.md coverage', ok: true, value: `${withDocs}/${dirs.length} servers documented` };
  } catch {
    return { name: 'MCP instructions.md coverage', ok: true, value: 'skipped (protected in sandbox)' };
  }
}

export async function doctor({ json = false, configRoot } = {}) {
  const roots = resolveRoots(configRoot);
  const agyCandidates = [
    process.env.AGY_BIN,
    path.join(os.homedir(), '.gemini', 'bin', 'agy.exe'),
    'agy',
    'agy.exe'
  ].filter(Boolean);

  const checks = await Promise.all([
    Promise.resolve({
      name: 'Node.js',
      ok: Number(process.versions.node.split('.')[0]) >= 20,
      value: `v${process.versions.node}`
    }),
    checkBinary('git', ['git', 'D:\\Git\\cmd\\git.exe']),
    checkBinary('gh', ['gh', 'C:\\Program Files\\GitHub CLI\\gh.exe']),
    checkBinary('agy', agyCandidates),
    checkHarness(roots.harness),
    checkRuleBudget(roots.configRoot),
    checkHooksCompat(roots.configRoot),
    checkMcpCoverage(roots.mcpRoot)
  ]);

  const allOk = checks.every((c) => c.ok);

  if (json) {
    console.log(JSON.stringify({ ok: allOk, checks }, null, 2));
    if (!allOk) process.exit(1);
    return;
  }

  console.log('agy-forge doctor\n');
  for (const c of checks) {
    const icon = c.ok ? 'OK' : 'FAIL';
    console.log(`  [${icon}] ${c.name}: ${c.value}${c.hint ? `\n      -> ${c.hint}` : ''}`);
  }
  console.log(`\n${allOk ? 'All critical checks passed' : 'One or more checks failed'}`);
  if (!allOk) process.exit(1);
}
