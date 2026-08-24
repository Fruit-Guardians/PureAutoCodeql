# Golden Cases and reference baseline

`manifest.json` is the authoritative, versioned case index shared by the Python V1 tests and the TypeScript V2 contracts. `manifest.schema.json` describes `golden.manifest/v1` and `golden.case/v1`.

Each case keeps the existing reference query and qlpack, and provides parallel `src` and `src_fixed` fixtures. The baseline runner creates both databases and all SARIF/BQRS files below a temporary directory, then removes them when the run exits. No CodeQL database or analysis output belongs in the repository.

Generate the reference-query truth baseline with an installed CodeQL CLI:

```bash
uv run python -m test.golden_baseline \
  --codeql "$(command -v codeql)" \
  --manifest test/golden/manifest.json \
  --output test/golden/baseline.json
```

The report has `golden.baseline/v1`. Stable semantic results are under `semantic`; host, tool runtime, timing and failure diagnostics are isolated under `tool`/`runtime`. For the bundled CodeQL distribution, extractor versions are recorded as the CodeQL CLI release. This is a reference-query baseline only. It does not call an LLM and is not an Agent-generation quality measurement.
