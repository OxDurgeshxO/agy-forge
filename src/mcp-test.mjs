/**
 * src/mcp-test.mjs
 * Spawns an MCP stdio server safely (shell: false, quoted arg parsing) and verifies
 * initialize + notifications/initialized + tools/list + zero non-JSON stdout contamination.
 */
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

export function splitCommand(cmd) {
  const tokens = [];
  let cur = '';
  let quote = null;
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (cur) { tokens.push(cur); cur = ''; }
    } else {
      cur += ch;
    }
  }
  if (cur) tokens.push(cur);
  return tokens;
}

export async function mcpTest({ cmd, timeout = 5000, json = false } = {}) {
  const tokens = splitCommand(cmd);
  if (!tokens.length) {
    if (json) console.log(JSON.stringify({ ok: false, error: 'Empty command' }));
    process.exit(2);
  }
  const [bin, ...args] = tokens;

  let proc;
  try {
    proc = spawn(bin, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: false,
      env: { ...process.env }
    });
  } catch (e) {
    const msg = `Failed to spawn: ${cmd} — ${e.message}`;
    if (json) console.log(JSON.stringify({ ok: false, error: msg }));
    else console.error(msg);
    process.exit(1);
  }

  const startTime = Date.now();
  const nonJsonLines = [];
  let stderrTail = '';
  proc.stderr.on('data', (d) => { stderrTail = (stderrTail + d.toString()).slice(-400); });

  const result = await new Promise((resolve) => {
    const rl = createInterface({ input: proc.stdout });
    const pending = new Map();
    const timer = setTimeout(() => {
      rl.close();
      proc.kill();
      resolve({ ok: false, error: `Timeout after ${timeout}ms${stderrTail ? `: ${stderrTail.trim()}` : ''}` });
    }, timeout);

    proc.on('exit', (code) => {
      if (pending.size > 0 && code !== 0) {
        clearTimeout(timer);
        rl.close();
        resolve({ ok: false, error: `Process exited ${code}${stderrTail ? `: ${stderrTail.trim()}` : ''}` });
      }
    });

    proc.on('error', (err) => {
      clearTimeout(timer);
      rl.close();
      resolve({ ok: false, error: err.message });
    });

    rl.on('line', (line) => {
      try {
        const msg = JSON.parse(line);
        if (msg.id != null && pending.has(msg.id)) {
          const fn = pending.get(msg.id);
          pending.delete(msg.id);
          fn(msg);
        }
      } catch {
        if (line.trim()) nonJsonLines.push(line.slice(0, 120));
      }
    });

    const req = (id, method, params = {}) => new Promise((resFn) => {
      pending.set(id, resFn);
      proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });

    (async () => {
      const init = await req(1, 'initialize', {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'agy-forge', version: '0.1.0' }
      });
      proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} }) + '\n');
      const tools = await req(2, 'tools/list', {});
      clearTimeout(timer);
      rl.close();
      proc.kill();

      const ok = Boolean(init.result?.serverInfo?.name) && Array.isArray(tools.result?.tools) && nonJsonLines.length === 0;
      resolve({
        ok,
        latencyMs: Date.now() - startTime,
        serverInfo: init.result?.serverInfo,
        protocolVersion: init.result?.protocolVersion,
        toolsCount: tools.result?.tools?.length ?? 0,
        nonJsonLines,
        error: ok ? null : (nonJsonLines.length ? 'Non-JSON bytes written to stdout' : 'Invalid initialize or tools/list response')
      });
    })();
  });

  if (json) {
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exit(1);
    return;
  }

  if (result.ok) {
    console.log(`OK: ${result.serverInfo?.name} v${result.serverInfo?.version}`);
    console.log(`   Protocol: ${result.protocolVersion} | Tools: ${result.toolsCount} | Latency: ${result.latencyMs}ms`);
  } else {
    console.error(`FAIL: ${result.error}`);
    process.exit(1);
  }
}
