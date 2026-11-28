/**
 * src/skill-scaffold.mjs
 * Creates a new skill directory with SKILL.md template.
 * Zero deps — pure Node.js.
 */
import { mkdir, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const DEFAULT_SKILLS_DIR = path.join(os.homedir(), '.gemini', 'config', 'skills');

function template(name, desc) {
  const today = new Date().toISOString().slice(0, 10);
  return `---
name: ${name}
description: ${desc ?? 'TODO: describe this skill'}
version: 0.1.0
tier: M
tags: []
last_verified: ${today}
---

# ${name}

## When to Use
TODO: describe trigger conditions.

## Procedure
1. TODO: step 1
2. TODO: step 2

## References
- TODO: add references
`.trimStart();
}

export async function scaffold({ name, desc, dryRun = false, json = false, outDir } = {}) {
  if (!name) {
    const msg = 'name is required. Usage: agy-forge skill scaffold <name> --desc "..."';
    if (json) { console.log(JSON.stringify({ ok: false, error: msg })); process.exit(2); }
    console.error(msg);
    process.exit(2);
  }

  const targetBase = outDir ?? DEFAULT_SKILLS_DIR;
  const skillDir = path.join(targetBase, name);
  const skillFile = path.join(skillDir, 'SKILL.md');
  const scriptsDir = path.join(skillDir, 'scripts');
  const refsDir = path.join(skillDir, 'references');

  // Check if already exists
  try {
    await access(skillDir);
    const msg = `Skill already exists: ${skillDir}`;
    if (json) { console.log(JSON.stringify({ ok: false, error: msg })); process.exit(1); }
    console.error(msg);
    process.exit(1);
  } catch {} // doesn't exist — good

  const content = template(name, desc);
  const created = [skillFile];

  if (dryRun) {
    if (json) {
      console.log(JSON.stringify({ ok: true, dryRun: true, skillDir, files: created }));
    } else {
      console.log(`[dry-run] Would create: ${skillDir}`);
      console.log(`[dry-run] SKILL.md preview:\n\n${content}`);
    }
    return;
  }

  await mkdir(skillDir, { recursive: true });
  await mkdir(scriptsDir, { recursive: true });
  await mkdir(refsDir, { recursive: true });
  await writeFile(skillFile, content, 'utf8');
  // .gitkeep for empty dirs
  await writeFile(path.join(scriptsDir, '.gitkeep'), '');
  await writeFile(path.join(refsDir, '.gitkeep'), '');

  if (json) {
    console.log(JSON.stringify({ ok: true, skillDir, files: created }));
  } else {
    console.log(`✅ Created skill: ${skillDir}`);
    console.log(`   Edit: ${skillFile}`);
  }
}
