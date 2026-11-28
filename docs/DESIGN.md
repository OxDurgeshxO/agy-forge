# DESIGN — agy-forge
Terminal UX conventions aligned with `clig.dev`:
- Human-readable status lines with explicit `[OK]` / `[FAIL]` prefixes on `stdout`/`stderr`.
- Strict JSON mode via `--json` for CI pipelines and programmatic invocation.
- Actionable remediation hints beneath failed `doctor` checks.
