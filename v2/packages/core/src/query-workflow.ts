import {
  asDomainError,
  CONTRACTS_VERSION,
  DomainError,
  parseSchema,
  QueryCandidateSchema,
  QueryPackManifestSchema,
  QueryVerificationSchema,
  QueryWorkflowStartInputSchema,
  QueryWorkflowStateSchema,
  QueryWorkflowStatusSchema,
  RunIdSchema,
  withRunId,
  type QueryCandidate,
  type QueryDiagnostic,
  type QueryPackManifest,
  type QueryVerification,
  type QueryWorkflowState,
  type QueryWorkflowStatus,
  type RunId,
  type VulnerabilitySpec,
  type DatabaseManifest,
  stableDigest,
} from "@pure-auto-codeql/contracts";

import type {
  ArtifactStorePort,
  ClockPort,
  CodeqlOperationOptions,
  CodeqlPort,
  QueryExecutionPort,
  QueryExecutionResult,
} from "./ports.js";
import { RunStatusService } from "./status-service.js";

const STATE_PATH = "workflow/state.json";
const DEFAULT_QLPACK = `name: pure-auto-codeql/generated\nversion: 0.0.1\ndependencies:\n  codeql/python-all: "*"\n`;

export class QueryWorkflowService {
  constructor(
    private readonly statusService: RunStatusService,
    private readonly codeql: CodeqlPort,
    private readonly queries: QueryExecutionPort,
    private readonly artifacts: ArtifactStorePort,
    private readonly clock: ClockPort,
  ) {}

  async start(input: unknown, options: CodeqlOperationOptions = { timeoutMs: 30_000 }): Promise<QueryWorkflowStatus> {
    const spec = parseSchema(QueryWorkflowStartInputSchema, input, "vulnerability spec");
    if (spec.vulnerability_description === undefined && spec.patch_description === undefined) {
      throw new DomainError("INVALID_INPUT", "input", "VulnerabilitySpec requires a vulnerability description or patch description", false, {
        specId: spec.spec_id,
      });
    }
    const run = await this.statusService.create();
    try {
      return await this.artifacts.withRunOperation(run.runId, options, async () => {
        const existing = await this.tryReadState(run.runId);
        if (existing !== undefined) {
          if (existing.spec.spec_id !== spec.spec_id) {
            throw new DomainError("INVALID_STATE_TRANSITION", "state", "Run already contains a different vulnerability spec", false, {
              runId: run.runId,
              existingSpecId: existing.spec.spec_id,
              requestedSpecId: spec.spec_id,
            });
          }
          return this.status(run.runId);
        }

        let vulnerableManifest: DatabaseManifest | undefined;
        let fixedManifest: DatabaseManifest | undefined;
        const databaseOptions: CodeqlOperationOptions = {
          timeoutMs: Math.min(options.timeoutMs, spec.timeout_ms),
          ...(options.signal === undefined ? {} : { signal: options.signal }),
        };
        vulnerableManifest = await this.codeql.inspectDatabase(spec.vulnerable_database.path, databaseOptions);
        if (vulnerableManifest.language !== undefined && vulnerableManifest.language !== "python") {
          throw new DomainError("DATABASE_INVALID", "database", "M2 only accepts a Python vulnerable database", false, {
            path: spec.vulnerable_database.path,
            language: vulnerableManifest.language,
          });
        }
        if (spec.fixed_database !== undefined) {
          fixedManifest = await this.codeql.inspectDatabase(spec.fixed_database.path, databaseOptions);
          if (fixedManifest.language !== undefined && fixedManifest.language !== "python") {
            throw new DomainError("DATABASE_INVALID", "database", "M2 only accepts a Python fixed database", false, {
              path: spec.fixed_database.path,
              language: fixedManifest.language,
            });
          }
        }

        const persistedSpec: VulnerabilitySpec = {
          ...spec,
          vulnerable_database: {
            ...spec.vulnerable_database,
            ...(vulnerableManifest?.canonicalPath === undefined ? {} : { canonical_path: vulnerableManifest.canonicalPath }),
            ...(vulnerableManifest?.codeqlVersion === undefined ? {} : { codeql_version: vulnerableManifest.codeqlVersion }),
          },
          ...(spec.fixed_database === undefined ? {} : {
            fixed_database: {
              ...spec.fixed_database,
              ...(fixedManifest?.canonicalPath === undefined ? {} : { canonical_path: fixedManifest.canonicalPath }),
              ...(fixedManifest?.codeqlVersion === undefined ? {} : { codeql_version: fixedManifest.codeqlVersion }),
            },
          }),
        };
        await this.statusService.start(run.runId, "workflow_start");
        const state: QueryWorkflowState = {
          schema_version: CONTRACTS_VERSION,
          spec: persistedSpec,
          candidates: [],
          verifications: [],
        };
        await this.writeState(run.runId, state);
        return this.status(run.runId);
      });
    } catch (error: unknown) {
      const domainError = withRunId(asDomainError(error), run.runId);
      if (domainError.code === "PROCESS_CANCELLED") {
        await this.statusService.cancel(run.runId, domainError.toRecord());
      } else if (domainError.code !== "WORKFLOW_BUSY") {
        await this.statusService.fail(run.runId, domainError.toRecord());
      }
      throw domainError;
    }
  }

  async status(input: unknown): Promise<QueryWorkflowStatus> {
    const runId = parseSchema(RunIdSchema, input, "run id");
    const run = await this.statusService.get(runId);
    const state = await this.readState(runId);
    const latest = state.verifications[state.verifications.length - 1];
    return parseSchema(
      QueryWorkflowStatusSchema,
      {
        schema_version: CONTRACTS_VERSION,
        run: {
          runId: run.runId,
          status: run.status,
          ...(run.phase === undefined ? {} : { phase: run.phase }),
          verificationLevel: run.verificationLevel,
        },
        spec: state.spec,
        candidates: state.candidates,
        verifications: state.verifications,
        ...(latest === undefined ? {} : { latest_verification: latest }),
        ...(state.pack === undefined ? {} : { pack: state.pack }),
      },
      "query workflow status",
    );
  }

  async verify(inputRunId: unknown, inputCandidate: unknown, options: CodeqlOperationOptions): Promise<QueryVerification> {
    const runId = parseSchema(RunIdSchema, inputRunId, "run id");
    const candidate = withCandidateDigest(parseSchema(QueryCandidateSchema, inputCandidate, "query candidate"));
    try {
      return await this.artifacts.withRunOperation(runId, options, async () => {
    const state = await this.readState(runId);
    if (candidate.spec_id !== state.spec.spec_id) {
      throw new DomainError("INVALID_INPUT", "input", "Query candidate does not belong to this vulnerability spec", false, {
        runId,
        candidateSpecId: candidate.spec_id,
        specId: state.spec.spec_id,
      });
    }
    if (candidate.round > state.spec.max_rounds) {
      throw new DomainError("INVALID_INPUT", "input", "Query candidate exceeds the workflow round budget", false, {
        runId,
        round: candidate.round,
        maxRounds: state.spec.max_rounds,
      });
    }

    const existingCandidate = state.candidates.find((item) => item.candidate_id === candidate.candidate_id);
    const existingIndex = existingCandidate === undefined ? -1 : state.candidates.indexOf(existingCandidate);
    const existing = state.verifications.find((item) => item.candidate_id === candidate.candidate_id);
    if (existingCandidate !== undefined && candidateDigest(existingCandidate) !== candidate.candidate_digest) {
      throw new DomainError("QUERY_INVALID_CANDIDATE", "input", "Candidate id was already used with different content", false, {
        runId,
        candidateId: candidate.candidate_id,
      });
    }
    if (existing !== undefined) {
      return existing;
    }
    if (existingIndex < 0 && state.candidates.length >= state.spec.max_rounds) {
      throw new DomainError("QUERY_BUDGET_EXCEEDED", "policy", "The query candidate round budget has been exhausted", false, {
        runId,
        maxRounds: state.spec.max_rounds,
      });
    }

    const run = await this.statusService.get(runId);
    if (run.status === "completed" || run.status === "failed" || run.status === "cancelled") {
      throw new DomainError("INVALID_STATE_TRANSITION", "state", `Cannot verify a candidate in ${run.status} run`, false, {
        runId,
        status: run.status,
      });
    }
    if (run.status === "checkpointed" || run.status === "created") {
      await this.statusService.start(runId, "query_verify");
    }

    await this.artifacts.writeArtifact(runId, `candidates/${candidate.candidate_id}/query.ql`, candidate.ql_text);
    await this.artifacts.writeArtifact(runId, `candidates/${candidate.candidate_id}/qlpack.yml`, DEFAULT_QLPACK);
    await this.artifacts.writeArtifact(runId, `candidates/${candidate.candidate_id}/candidate.json`, `${JSON.stringify(candidate, null, 2)}\n`);

    let execution: QueryExecutionResult;
    try {
      const queryOptions = options.signal === undefined
        ? { timeoutMs: Math.min(options.timeoutMs, state.spec.timeout_ms) }
        : { signal: options.signal, timeoutMs: Math.min(options.timeoutMs, state.spec.timeout_ms) };
      execution = await this.queries.execute(
        { runId, candidate, spec: state.spec, artifactRoot: this.artifacts.artifactRoot(runId) },
        queryOptions,
      );
    } catch (error: unknown) {
      const domainError = asDomainError(error);
      const withId = domainError.details.runId === runId
        ? domainError
        : new DomainError(domainError.code, domainError.category, domainError.message, domainError.retryable, {
            ...domainError.details,
            runId,
          });
      if (withId.code === "PROCESS_CANCELLED") {
        await this.statusService.cancel(runId, withId.toRecord());
      } else {
        await this.statusService.fail(runId, withId.toRecord());
      }
      throw withId;
    }

    const verification = this.evaluate(runId, candidate, state.spec, execution);
    const nextState: QueryWorkflowState = {
      ...state,
      candidates: existingCandidate === undefined
        ? [...state.candidates, candidate]
        : state.candidates.map((item) => item.candidate_id === candidate.candidate_id ? candidate : item),
      verifications: [...state.verifications, verification],
    };
    await this.artifacts.writeArtifact(runId, `candidates/${candidate.candidate_id}/verification.json`, `${JSON.stringify(verification, null, 2)}\n`);
    await this.writeState(runId, nextState);

    if (verification.status === "passed") {
      await this.statusService.checkpoint(runId, "query_verify", verification.verification_level);
    }
    return verification;
      });
    } catch (error: unknown) {
      const domainError = asDomainError(error);
      if (domainError.code === "PROCESS_CANCELLED" && domainError.details.waitingForWorkflowLease !== true) {
        const withId = withRunId(domainError, runId);
        await this.statusService.cancel(runId, withId.toRecord()).catch(() => undefined);
        throw withId;
      }
      if (domainError.code === "PROCESS_CANCELLED") {
        throw withRunId(domainError, runId);
      }
      throw domainError;
    }
  }

  async finalize(input: unknown, options: CodeqlOperationOptions = { timeoutMs: 30_000 }): Promise<QueryPackManifest> {
    const runId = parseSchema(RunIdSchema, input, "run id");
    return this.artifacts.withRunOperation(runId, options, async () => {
    const state = await this.readState(runId);
    const verification = [...state.verifications].reverse().find((item) => item.status === "passed");
    if (verification === undefined) {
      throw new DomainError("INVALID_STATE_TRANSITION", "state", "A passed query verification is required before finalization", false, {
        runId,
      });
    }
    const candidate = state.candidates.find((item) => item.candidate_id === verification.candidate_id);
    if (candidate === undefined) {
      throw new DomainError("ARTIFACT_CORRUPT", "artifact", "Verification references a missing query candidate", false, {
        runId,
        candidateId: verification.candidate_id,
      });
    }
    const packRoot = "query-pack";
    const queryText = candidate.ql_text;
    const specText = `${JSON.stringify(state.spec, null, 2)}\n`;
    const verificationText = `${JSON.stringify(verification, null, 2)}\n`;
    const candidateText = `${JSON.stringify(candidate, null, 2)}\n`;
    const evidence = {
      schema_version: CONTRACTS_VERSION,
      run_id: runId,
      candidate_id: candidate.candidate_id,
      vulnerable: verification.vulnerable,
      fixed: verification.fixed,
      diagnostics: verification.diagnostics,
    };
    const evidenceText = `${JSON.stringify(evidence, null, 2)}\n`;
    const pack = parseSchema(
      QueryPackManifestSchema,
      {
        schema_version: CONTRACTS_VERSION,
        pack_id: `pack-${runId}-${candidate.query_id}`,
        run_id: runId,
        spec_id: state.spec.spec_id,
        query_id: candidate.query_id,
        language: "python",
        cwe: state.spec.cwe,
        provenance: state.spec.provenance.source,
        files: {
          query: "query.ql",
          candidate: "candidate.json",
          spec: "spec.json",
          verification: "verification.json",
          qlpack: "qlpack.yml",
          evidence: "evidence.json",
          reproduce: "REPRODUCE.md",
          manifest: "query-pack-manifest.json",
        },
        replay: {
          working_directory: ".",
          compile: ["codeql", "query", "compile", "query.ql", "--threads=1"],
          vulnerable: ["codeql", "database", "analyze", "<vulnerable_database>", "query.ql", "--format=sarif-latest", "--output=vulnerable.sarif", "--threads=1"],
          ...(state.spec.fixed_database === undefined ? {} : {
            fixed: ["codeql", "database", "analyze", "<fixed_database>", "query.ql", "--format=sarif-latest", "--output=fixed.sarif", "--threads=1"],
          }),
          databases: {
            vulnerable: state.spec.vulnerable_database.path,
            ...(state.spec.fixed_database === undefined ? {} : { fixed: state.spec.fixed_database.path }),
          },
        },
        verification,
        integrity: {
          query: stableDigest(queryText),
          candidate: stableDigest(candidateText),
          spec: stableDigest(specText),
          verification: stableDigest(verificationText),
        },
        created_at: this.clock.now(),
        platform: "posix",
      },
      "query pack manifest",
    );
    await this.artifacts.writeArtifact(runId, `${packRoot}/query.ql`, queryText);
    await this.artifacts.writeArtifact(runId, `${packRoot}/candidate.json`, candidateText);
    await this.artifacts.writeArtifact(runId, `${packRoot}/spec.json`, specText);
    await this.artifacts.writeArtifact(runId, `${packRoot}/verification.json`, verificationText);
    await this.artifacts.writeArtifact(runId, `${packRoot}/qlpack.yml`, DEFAULT_QLPACK);
    await this.artifacts.writeArtifact(runId, `${packRoot}/evidence.json`, evidenceText);
    await this.artifacts.writeArtifact(runId, `${packRoot}/REPRODUCE.md`, `# Reproduce\n\nRun from the Query Pack directory:\n\n\`codeql query compile query.ql --threads=1\`\n\n\`codeql database analyze <vulnerable_database> query.ql --format=sarif-latest --output=vulnerable.sarif --threads=1\`\n${state.spec.fixed_database === undefined ? "" : "\n\`codeql database analyze <fixed_database> query.ql --format=sarif-latest --output=fixed.sarif --threads=1\`\n"}\nThe original vulnerable database path was: ${state.spec.vulnerable_database.path}\n${state.spec.fixed_database === undefined ? "No fixed database was provided.\n" : `The original fixed database path was: ${state.spec.fixed_database.path}\n`}For relocated replay use: pure-auto-codeql query-pack verify <pack-dir> --vulnerable-db <path> [--fixed-db <path>]\n`);
    await this.artifacts.writeArtifact(runId, `${packRoot}/query-pack-manifest.json`, `${JSON.stringify(pack, null, 2)}\n`);
    await this.writeState(runId, { ...state, pack });
    await this.statusService.complete(runId, verification.verification_level, "workflow_finalize");
    return pack;
    });
  }

  private evaluate(
    runId: RunId,
    candidate: QueryCandidate,
    spec: VulnerabilitySpec,
    execution: QueryExecutionResult,
  ): QueryVerification {
    const diagnostics: QueryDiagnostic[] = [...execution.diagnostics];
    const fixedObservation = spec.fixed_database === undefined ? notRunFixedObservation() : execution.fixed;
    if (execution.compile.status !== "passed") {
      diagnostics.push(this.diagnostic("QUERY_COMPILE_FAILED", "compile", "Query compilation failed", candidate, runId));
    }
    if (!within(execution.vulnerable.result_count, spec.validation.vulnerable_min_results, spec.validation.vulnerable_max_results)) {
      diagnostics.push(this.diagnostic("QUERY_RESULT_MISMATCH", "vulnerable", "Vulnerable database result count is outside the manifest policy", candidate, runId, {
        resultCount: execution.vulnerable.result_count,
        minimum: spec.validation.vulnerable_min_results,
        maximum: spec.validation.vulnerable_max_results,
      }));
    }
    if (spec.validation.must_have_code_flow && execution.vulnerable.code_flow_count < 1) {
      diagnostics.push(this.diagnostic("QUERY_CODE_FLOW_MISSING", "vulnerable", "Vulnerable database did not produce a source-to-sink code flow", candidate, runId));
    }
    if (spec.validation.expected_rule_ids !== undefined) {
      const observed = new Set(execution.vulnerable.rule_ids);
      const missing = spec.validation.expected_rule_ids.filter((ruleId) => !observed.has(ruleId));
      if (missing.length > 0) {
        diagnostics.push(this.diagnostic("QUERY_VULNERABLE_EXPECTATION_FAILED", "vulnerable", "Vulnerable result rule ids do not satisfy the manifest expectation", candidate, runId, {
          missingRuleIds: missing,
          observedRuleIds: execution.vulnerable.rule_ids,
        }));
      }
    }
    const semanticExpectations = [
      ...(spec.validation.source === undefined ? [] : [["source", spec.validation.source] as const]),
      ...(spec.validation.sink === undefined ? [] : [["sink", spec.validation.sink] as const]),
    ];
    if (semanticExpectations.length > 0) {
      const matchingFlow = execution.vulnerable.flow_evidence.find((flow) => semanticExpectations.every(([role, expectation]) => {
        const endpoint = role === "source" ? flow.source : flow.sink;
        const endpointLocations = endpoint === undefined ? flow.path : [endpoint];
        return endpointLocations.some((location) => locationMatches(expectation.file, expectation.line, location))
          || (expectation.file === undefined && expectation.line === undefined && execution.vulnerable.semantic_matches.some((match) =>
            match.role === role && match.label.toLowerCase().includes(expectation.label.toLowerCase())));
      }));
      if (matchingFlow === undefined) {
        diagnostics.push(this.diagnostic("QUERY_SEMANTIC_MISMATCH", "vulnerable", "Vulnerable code flow does not match the manifest Source/Sink expectation", candidate, runId, {
          expected: semanticExpectations.map(([role, expectation]) => ({ role, file: expectation.file, line: expectation.line, label: expectation.label })),
          observedFlows: execution.vulnerable.flow_evidence,
          observedSemanticMatches: execution.vulnerable.semantic_matches,
        }));
      }
    }
    if (spec.fixed_database !== undefined && !within(execution.fixed.result_count, spec.validation.fixed_min_results, spec.validation.fixed_max_results)) {
      diagnostics.push(this.diagnostic(execution.fixed.result_count > 0 ? "QUERY_FIXED_FALSE_POSITIVE" : "QUERY_FIXED_DATABASE_MISMATCH", "fixed", "Fixed database result count is outside the manifest policy", candidate, runId, {
        resultCount: execution.fixed.result_count,
        minimum: spec.validation.fixed_min_results,
        maximum: spec.validation.fixed_max_results,
      }));
    }
    if (spec.fixed_database === undefined) {
      diagnostics.push({
        schema_version: CONTRACTS_VERSION,
        code: "QUERY_DIFFERENTIAL_NOT_RUN",
        severity: "warning",
        message: "No fixed database was provided; differential verification was not run",
        retryable: false,
        candidate_id: candidate.candidate_id,
        run_id: runId,
        stage: "fixed",
        details: { suggestion: "Provide a fixed database to obtain differential verification" },
      });
    }
    if (execution.vulnerable.result_count === 0 && spec.validation.vulnerable_min_results > 0) {
      diagnostics.push(this.diagnostic("QUERY_EMPTY_RESULT", "vulnerable", "Vulnerable database produced no result", candidate, runId));
    }
    const passed = execution.compile.status === "passed"
      && execution.vulnerable.status === "passed"
      && (spec.fixed_database === undefined || fixedObservation.status === "passed")
      && diagnostics.every((diagnostic) => diagnostic.severity !== "error");
    return parseSchema(
      QueryVerificationSchema,
      {
        schema_version: CONTRACTS_VERSION,
        verification_id: `verification-${runId}-${candidate.candidate_id}`,
        run_id: runId,
        spec_id: spec.spec_id,
        candidate_id: candidate.candidate_id,
        round: candidate.round,
        status: passed ? "passed" : "failed",
        passed,
        verification_level: passed
          ? (spec.fixed_database === undefined ? "reproduced" : "differential")
          : execution.compile.status === "passed" ? "compiled" : "generated",
        compile: execution.compile,
        vulnerable: execution.vulnerable,
        fixed: fixedObservation,
        diagnostics,
        elapsed_ms: execution.elapsedMs,
        ...(execution.codeqlCliVersion === undefined ? {} : { codeql_cli_version: execution.codeqlCliVersion }),
        ...(execution.extractorInfo === undefined ? {} : { extractor_info: execution.extractorInfo }),
        cancelled: execution.cancelled ?? false,
        timed_out: execution.timedOut ?? false,
      },
      "query verification",
    );
  }

  private diagnostic(
    code: QueryDiagnostic["code"],
    stage: QueryDiagnostic["stage"],
    message: string,
    candidate: QueryCandidate,
    runId: RunId,
    details: Record<string, unknown> = {},
  ): QueryDiagnostic {
    return {
      schema_version: CONTRACTS_VERSION,
      code,
      severity: "error",
      message,
      retryable: false,
      candidate_id: candidate.candidate_id,
      run_id: runId,
      ...(stage === undefined ? {} : { stage }),
      details,
    };
  }

  private async readState(runId: RunId): Promise<QueryWorkflowState> {
    const raw = await this.artifacts.readArtifact(runId, STATE_PATH);
    if (raw === undefined) {
      throw new DomainError("ARTIFACT_NOT_FOUND", "artifact", `Query workflow state for ${runId} was not found`, false, { runId });
    }
    try {
      return parseSchema(QueryWorkflowStateSchema, JSON.parse(raw) as unknown, "query workflow state");
    } catch (error: unknown) {
      if (error instanceof DomainError && error.code === "INVALID_INPUT") {
        throw new DomainError("ARTIFACT_CORRUPT", "artifact", `Query workflow state for ${runId} is invalid`, false, {
          runId,
          reason: error.message,
        });
      }
      throw error;
    }
  }

  private async tryReadState(runId: RunId): Promise<QueryWorkflowState | undefined> {
    const raw = await this.artifacts.readArtifact(runId, STATE_PATH);
    if (raw === undefined) {
      return undefined;
    }
    return parseSchema(QueryWorkflowStateSchema, JSON.parse(raw) as unknown, "query workflow state");
  }

  private async writeState(runId: RunId, state: QueryWorkflowState): Promise<void> {
    const parsed = parseSchema(QueryWorkflowStateSchema, state, "query workflow state");
    await this.artifacts.writeArtifact(runId, STATE_PATH, `${JSON.stringify(parsed, null, 2)}\n`);
  }
}

function within(value: number, minimum: number, maximum: number): boolean {
  return value >= minimum && value <= maximum;
}

function notRunFixedObservation(): QueryExecutionResult["fixed"] {
  return {
    database: "fixed",
    status: "not_run",
    result_count: 0,
    code_flow_count: 0,
    rule_ids: [],
    locations: [],
    flow_evidence: [],
    semantic_matches: [],
    elapsed_ms: 0,
  };
}

function withCandidateDigest(candidate: QueryCandidate): QueryCandidate {
  return { ...candidate, candidate_digest: candidateDigest(candidate) };
}

function candidateDigest(candidate: QueryCandidate): string {
  return stableDigest(JSON.stringify({
    schema_version: candidate.schema_version,
    candidate_id: candidate.candidate_id,
    query_id: candidate.query_id,
    spec_id: candidate.spec_id,
    language: candidate.language,
    ql_text: candidate.ql_text,
    round: candidate.round,
    origin: candidate.origin,
    parent_candidate_id: candidate.parent_candidate_id,
    rationale: candidate.rationale,
  }));
}

function locationMatches(expectedFile: string | undefined, expectedLine: number | undefined, location: { file: string; start_line: number }): boolean {
  if (expectedFile === undefined || expectedLine === undefined) {
    return false;
  }
  const normalize = (value: string): string => value.replace(/^file:\/\//, "").replaceAll("\\", "/").replace(/^\.\//, "");
  const expected = normalize(expectedFile);
  const actual = normalize(location.file);
  const expectedBasename = expected.split("/").pop();
  const pathMatches = actual === expected || actual.endsWith(`/${expected}`) || (expectedBasename !== undefined && actual === expectedBasename);
  return pathMatches && location.start_line === expectedLine;
}
