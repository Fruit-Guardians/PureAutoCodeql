# PureAutoCodeQL V2 M0/M2

This workspace contains the isolated TypeScript M0 foundation for V2. The Python V1 remains the repository's existing runtime and is not imported by these packages.

## Packages

- `@pure-auto-codeql/contracts`: versioned TypeBox schemas and static types.
- `@pure-auto-codeql/core`: ports, deterministic run state, database workflow, query verification and Query Pack finalization.
- `@pure-auto-codeql/codeql-runner`: Node adapters for safe CodeQL inspection, query compile/analyze and SARIF summaries.
- `@pure-auto-codeql/pi-extension`: thin Pi commands plus `codeql_database`, `codeql_workflow` and `codeql_query` tools.
- `@pure-auto-codeql/cli`: deterministic local CLI entry point, including model-free candidate replay.

## Development

```bash
npm install
npm run typecheck
npm test
npm run pack:check
```

The local extension can be loaded temporarily without changing `~/.pi`:

```bash
pi -e ./v2/packages/pi-extension/dist/index.js
```

The CLI is available after building through its workspace binary:

```bash
npm run build
npx --workspace @pure-auto-codeql/cli pure-auto-codeql-v2 doctor --json
```

M0 intentionally does not create CodeQL databases or run target-project build scripts. `database inspect` and `database validate` are read-only.

## M2 Python query workflow

M2 is limited to Python and keeps query generation in the host Pi Agent Loop. Core never starts a second Agent; it receives a structured `VulnerabilitySpec` and `QueryCandidate`, then deterministically compiles, analyzes, diagnoses, checkpoints and finalizes a complete Query Pack.

```bash
npm run build
npx --workspace @pure-auto-codeql/cli pure-auto-codeql-v2 workflow start --spec ./spec.json --json
npx --workspace @pure-auto-codeql/cli pure-auto-codeql-v2 query verify <run-id> --candidate ./candidate.json --json
npx --workspace @pure-auto-codeql/cli pure-auto-codeql-v2 workflow finalize <run-id> --json
npx --workspace @pure-auto-codeql/cli pure-auto-codeql-v2 query-pack verify ./query-pack --vulnerable-db /path/to/vulnerable --fixed-db /path/to/fixed --json
```

The final artifact contains relative-root `query.ql`, `candidate.json`, `qlpack.yml`, `spec.json`, `verification.json`, `evidence.json`, `REPRODUCE.md` and `query-pack-manifest.json`. On the accepted POSIX path, `query-pack verify` checks artifact digests, re-runs compile/analyze from the relocated pack, and never calls a model or reads the original run. A run with only a vulnerable database is reported as `reproduced`; `differential` is reserved for a verified fixed database.

The five-run real Golden evaluator is opt-in and never falls back to fake success. Set `PURE_AUTO_CODEQL_M2_GENERATOR` to an approved no-shell model-wrapper executable, optionally set `PURE_AUTO_CODEQL_M2_GENERATOR_ARGS` to a JSON argument array, and use `PURE_AUTO_CODEQL_M2_GENERATOR_MODE=counted` plus the approved-run gate. The wrapper must return `candidate` and complete `metadata` (`provider`, `model`, `adapter_version`, scalar `parameters`, and input/output/total token usage). Ordinary external wrappers remain diagnostic and cannot enter the 4/5 count. The generator receives sanitized input with no reference query content; the evaluator performs exact-copy leak detection only after the wrapper exits. Set `PURE_AUTO_CODEQL_M2_REPORT=/tmp/m2-golden-report.json` to persist the versioned report without raw model output or secrets. Without the wrapper/key, the command exits with an explicit `BLOCKED` result.

The evaluator also accepts an external real-project case and prebuilt databases. Set `PURE_AUTO_CODEQL_M2_CASE_FILE`, `PURE_AUTO_CODEQL_M2_VULNERABLE_DB`, `PURE_AUTO_CODEQL_M2_FIXED_DB` and `PURE_AUTO_CODEQL_M2_WORKSPACE_ROOT`; the workspace root must contain both database paths. `test/m2-real-kohya.case.json` is a reproducible Python example for `bmaltais/kohya_ss` and uses `--build-mode=none` database creation. The OpenAI-compatible adapter is `test/m2-openai-compatible-wrapper.mjs`.

## Platform support

M0 lock and process-cleanup validation currently covers the POSIX/macOS path used by this repository. Windows is not an accepted support target in this milestone: Windows process-tree cleanup and Windows CI have not been implemented or validated. The project must not be treated as cross-platform complete until those gates are added.

The run lock uses an atomically created directory with a unique owner-token file. Stale recovery renames only the exact observed owner entry and then uses non-recursive `rmdir`; release validates the owner token before removing anything, so a previous owner cannot remove a replacement owner’s state.
