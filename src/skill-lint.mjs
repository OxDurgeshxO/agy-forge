/**
 * src/skill-lint.mjs
 * Cross-platform Tier-1 SKILL.md frontmatter + reference integrity validator (CRLF-safe).
 */
import fs from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const VALID_TIERS = ['S', 'M', 'L', 'XL'];

async function findSkillFiles(dir) {
  const results = [];
  async function walk(d) {
    const entries = await readdir(d, { withFileTypes: true });
    for (const e of entries) {
      const full = path.join(d, e.name);
      if (e.isDirectory() && !e.name.startsWith('_') && !e.name.startsWith('.') && e.name !== 'node_modules') {
        await walk(full);
      } else if (e.isFile() && e.name === 'SKILL.md') {
        results.push(full);
      }
    }
  }
  await walk(dir);
  return results;
}

function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return null;
  const fmText = match[1];
  const fm = {};
  for (const rawLine of fmText.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (!line || line.startsWith(' ') || line.startsWith('-')) continue;
    const idx = line.indexOf(':');
    if (idx > 0) {
      const k = line.slice(0, idx).trim();
      const v = line.slice(idx + 1).trim();
      fm[k] = v;
    }
  }
  fm._raw = fmText;
  return fm;
}

function lintFile(filePath, content) {
  const issues = [];
  const dir = path.dirname(filePath);
  const fm = parseFrontmatter(content);
  if (!fm) {
    issues.push('Missing YAML frontmatter (--- ... ---)');
    return issues;
  }

  if (!/^name:\s*\S+/m.test(fm._raw)) issues.push('Missing required field: name');
  if (!/^description:/m.test(fm._raw)) issues.push('Missing required field: description');

  const tier = fm.load_tier || fm.tier;
  if (!tier) {
    issues.push('Missing required field: load_tier (or tier)');
  } else if (!VALID_TIERS.includes(tier.replace(/['"]/g, ''))) {
    issues.push(`Invalid tier "${tier}" — must be one of: ${VALID_TIERS.join(', ')}`);
  }

  if (!/^last_verified:/m.test(fm._raw)) issues.push('Missing required field: last_verified');
  if (!/^triggers:/m.test(fm._raw)) issues.push('Missing Tier-1 field: triggers');
  if (!/^negative_triggers:/m.test(fm._raw) && !/Do NOT load/i.test(content)) {
    issues.push('Missing Tier-1 field: negative_triggers (or Do NOT load guidance)');
  }

  // Validate referenced files exist (matching skills-integrity.mjs pattern)
  const refRegex = /(?<![\w/`])(references\/[A-Za-z0-9._\-/]+\.md|scripts\/[A-Za-z0-9._\-]+\.(?:py|ps1|mjs))/g;
  let match;
  while ((match = refRegex.exec(content)) !== null) {
    const rel = match[1];
    const target = path.join(dir, rel.split('/').join(path.sep));
    if (!fs.existsSync(target)) {
      issues.push(`Dangling reference path: ${rel}`);
    }
  }

  const body = content.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trim();
  if (body.length < 50) issues.push('Body too short (< 50 chars)');
  return issues;
}

export async function lint({ dir, json = false } = {}) {
  const targetDir = dir
    ? path.resolve(dir)
    : path.join(process.env.HOME ?? process.env.USERPROFILE, '.gemini', 'config', 'skills');

  let files;
  try {
    files = await findSkillFiles(targetDir);
  } catch (e) {
    const msg = `Cannot read directory: ${targetDir} — ${e.message}`;
    if (json) { console.log(JSON.stringify({ ok: false, error: msg })); process.exit(1); }
    console.error(msg);
    process.exit(1);
  }

  const results = [];
  for (const f of files) {
    const content = await readFile(f, 'utf8');
    const issues = lintFile(f, content);
    results.push({ file: f, ok: issues.length === 0, issues });
  }

  const failed = results.filter((r) => !r.ok);
  const ok = failed.length === 0;

  if (json) {
    console.log(JSON.stringify({ ok, total: results.length, failed: failed.length, results }, null, 2));
    if (!ok) process.exit(1);
    return;
  }

  console.log(`skill lint -> ${targetDir}\n`);
  for (const r of results) {
    if (r.ok) console.log(`  [OK] ${path.relative(targetDir, r.file)}`);
    else {
      console.log(`  [FAIL] ${path.relative(targetDir, r.file)}`);
      for (const iss of r.issues) console.log(`      - ${iss}`);
    }
  }
  console.log(`\n${ok ? 'PASS' : 'FAIL'}: ${results.length} files, ${failed.length} failures`);
  if (!ok) process.exit(1);
}
