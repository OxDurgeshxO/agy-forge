# RULES — agy-forge
1. **Zero Third-Party Dependencies**: Strictly Node.js >= 20 built-ins (`node:util`, `node:fs/promises`, `node:child_process`).
2. **Deterministic Exit Codes**: `0` pass, `1` check/runtime failure, `2` usage/CLI syntax error.
3. **JSON Machine Parity**: `--json` prints valid single JSON document to stdout with zero extra noise.
4. **Dry-Run Guarantee**: `--dry-run` performs zero filesystem mutations.
5. **No Shell Interpolation**: Invoke child processes only with `shell: false` and tokenized args.
