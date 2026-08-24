import { join } from "node:path";

import {
  CONTRACTS_VERSION,
  DomainError,
  type QueryCandidate,
  type QueryCompileObservation,
  type QueryDatabaseObservation,
  type QueryDiagnostic,
  type QueryFlowEvidence,
  type QueryLocation,
  type QuerySemanticMatch,
  type VulnerabilitySpec,
} from "@pure-auto-codeql/contracts";
import type {
  CodeqlOperationOptions,
  ProcessPort,
  ProcessResult,
  QueryExecutionPort,
  QueryExecutionRequest,
  QueryExecutionResult,
} from "@pure-auto-codeql/core";

import { NodeFileSystemPort } from "./node-filesystem.js";
import { NodeProcessPort } from "./node-process.js";
import { sanitizeOutput } from "./output.js";

const DEFAULT_MAX_OUTPUT_BYTES = 256 * 1024;
const DEFAULT_QLPACK = `name: pure-auto-codeql/generated\nversion: 0.0.1\ndependencies:\n  codeql/python-all: "*"\n`;

export interface QueryRunnerOptions {
  readonly executable?: string;
  readonly cwd?: string;
  readonly process?: ProcessPort;
  readonly filesystem?: import("@pure-auto-codeql/core").FileSystemPort;
  readonly maxOutputBytes?: number;
}

export class CodeqlQueryRunner implements QueryExecutionPort {
  private readonly executable: string;
  private readonly cwd: string | undefined;
  private readonly process: ProcessPort;
  private readonly filesystem: import("@pure-auto-codeql/core").FileSystemPort;
  private readonly maxOutputBytes: number;

  constructor(options: QueryRunnerOptions = {}) {
    this.executable = options.executable ?? process.env.CODEQL_PATH ?? "codeql";
    this.cwd = options.cwd;
    this.process = options.process ?? new NodeProcessPort();
    this.filesystem = options.filesystem ?? new NodeFileSystemPort();
    this.maxOutputBytes = options.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES;
  }

  async execute(request: QueryExecutionRequest, options: CodeqlOperationOptions): Promise<QueryExecutionResult> {
    const candidateDirectory = join(request.artifactRoot, "candidates", request.candidate.candidate_id);
    const queryPath = join(candidateDirectory, "query.ql");
    const qlpackPath = join(candidateDirectory, "qlpack.yml");
    await this.filesystem.ensureDirectory(candidateDirectory);
    if (!(await this.filesystem.exists(queryPath))) {
      await this.filesystem.writeTextAtomic(queryPath, request.candidate.ql_text);
    }
    if (!(await this.filesystem.exists(qlpackPath))) {
      await this.filesystem.writeTextAtomic(qlpackPath, DEFAULT_QLPACK);
    }

    const startedAt = Date.now();
    const versionResult = await this.executeProcess(["version"], candidateDirectory, options);
    const extractorResult = await this.executeProcess(["resolve", "languages"], candidateDirectory, options);
    const codeqlCliVersion = successful(versionResult) ? firstLine(versionResult.stdout || versionResult.stderr) : undefined;
    const extractorInfo = successful(extractorResult) ? sanitizeOutput(extractorResult.stdout).trim() : undefined;
    const compileStartedAt = Date.now();
    const compileProcess = await this.executeProcess(
      ["query", "compile", queryPath, "--threads=1"],
      candidateDirectory,
      options,
    );
    const compile = compileObservation(compileProcess, Date.now() - compileStartedAt);
    const diagnostics: QueryDiagnostic[] = [];
    const compileDiagnostic = processDiagnostic(compileProcess, "compile", request.candidate, request.runId, "QUERY_COMPILE_FAILED");
    if (compileDiagnostic !== undefined) {
      diagnostics.push(compileDiagnostic);
    }
    if (compile.status !== "passed") {
      return {
        compile,
        vulnerable: notRunObservation("vulnerable"),
        fixed: notRunObservation("fixed"),
        diagnostics,
        elapsedMs: Date.now() - startedAt,
        ...(codeqlCliVersion === undefined ? {} : { codeqlCliVersion }),
        ...(extractorInfo === undefined ? {} : { extractorInfo }),
        cancelled: compileProcess.cancelled,
        timedOut: compileProcess.timedOut,
      };
    }

    const vulnerable = await this.analyzeDatabase(
      request,
      request.spec.vulnerable_database.path,
      "vulnerable",
      queryPath,
      candidateDirectory,
      options,
      diagnostics,
    );
    const fixed = request.spec.fixed_database === undefined
      ? notRunObservation("fixed")
      : await this.analyzeDatabase(
          request,
          request.spec.fixed_database.path,
          "fixed",
          queryPath,
          candidateDirectory,
          options,
          diagnostics,
        );
    return {
      compile,
      vulnerable,
      fixed,
      diagnostics,
      elapsedMs: Date.now() - startedAt,
      ...(codeqlCliVersion === undefined ? {} : { codeqlCliVersion }),
      ...(extractorInfo === undefined ? {} : { extractorInfo }),
      cancelled: compileProcess.cancelled || vulnerable.status === "failed" && vulnerable.result_count === 0 && diagnostics.some((item) => item.code === "QUERY_CANCELLED"),
      timedOut: compileProcess.timedOut || diagnostics.some((item) => item.code === "QUERY_TIMEOUT"),
    };
  }

  private async analyzeDatabase(
    request: QueryExecutionRequest,
    databasePath: string,
    database: "vulnerable" | "fixed",
    queryPath: string,
    candidateDirectory: string,
    options: CodeqlOperationOptions,
    diagnostics: QueryDiagnostic[],
  ): Promise<QueryDatabaseObservation> {
    const startedAt = Date.now();
    const sarifPath = join(candidateDirectory, `${database}.sarif`);
    const result = await this.executeProcess(
      ["database", "analyze", databasePath, queryPath, "--format=sarif-latest", `--output=${sarifPath}`, "--threads=1"],
      candidateDirectory,
      options,
    );
    const artifactPath = `candidates/${request.candidate.candidate_id}/${database}.sarif`;
    const diagnostic = processDiagnostic(result, database, request.candidate, request.runId, "QUERY_ANALYZE_FAILED");
    if (diagnostic !== undefined) {
      diagnostics.push(diagnostic);
    }
    if (!successful(result)) {
      return {
        database,
        status: "failed",
        result_count: 0,
        code_flow_count: 0,
        rule_ids: [],
        locations: [],
        flow_evidence: [],
        semantic_matches: [],
        artifact_path: artifactPath,
        elapsed_ms: Date.now() - startedAt,
      };
    }
    let sarif: unknown;
    try {
      sarif = JSON.parse(await this.filesystem.readText(sarifPath)) as unknown;
    } catch (error: unknown) {
      diagnostics.push({
        schema_version: CONTRACTS_VERSION,
        code: "QUERY_ANALYZE_FAILED",
        severity: "error",
        message: "CodeQL analyze did not produce readable SARIF",
        retryable: false,
        candidate_id: request.candidate.candidate_id,
        run_id: request.runId,
        stage: database,
        details: { reason: error instanceof Error ? error.message : "invalid SARIF" },
      });
      return {
        database,
        status: "failed",
        result_count: 0,
        code_flow_count: 0,
        rule_ids: [],
        locations: [],
        flow_evidence: [],
        semantic_matches: [],
        artifact_path: artifactPath,
        elapsed_ms: Date.now() - startedAt,
      };
    }
    const summary = summarizeSarif(sarif);
    return {
      database,
      status: "passed",
      ...summary,
      artifact_path: artifactPath,
      elapsed_ms: Date.now() - startedAt,
    };
  }

  private async executeProcess(
    args: readonly string[],
    cwd: string,
    options: CodeqlOperationOptions,
  ): Promise<ProcessResult> {
    const command = {
      executable: this.executable,
      args,
      cwd: this.cwd ?? cwd,
      shell: false as const,
    };
    const processOptions = options.signal === undefined
      ? { timeoutMs: options.timeoutMs, maxOutputBytes: this.maxOutputBytes }
      : { signal: options.signal, timeoutMs: options.timeoutMs, maxOutputBytes: this.maxOutputBytes };
    try {
      return await this.process.execute(command, processOptions);
    } catch (error: unknown) {
      if (error instanceof DomainError) {
        throw error;
      }
      const message = error instanceof Error ? error.message : "CodeQL query process could not be started";
      if (message.includes("ENOENT") || message.includes("not found")) {
        throw new DomainError("CODEQL_CLI_NOT_FOUND", "environment", "CodeQL CLI was not found", false, {
          executable: this.executable,
        });
      }
      throw new DomainError("PROCESS_CRASHED", "process", message, true, { executable: this.executable });
    }
  }
}

function compileObservation(result: ProcessResult, elapsedMs: number): QueryCompileObservation {
  return {
    status: successful(result) ? "passed" : "failed",
    elapsed_ms: elapsedMs,
  };
}

function firstLine(value: string): string | undefined {
  const line = sanitizeOutput(value).split(/\r?\n/)[0]?.trim();
  return line === undefined || line.length === 0 ? undefined : line;
}

function notRunObservation(database: "vulnerable" | "fixed"): QueryDatabaseObservation {
  return {
    database,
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

function successful(result: ProcessResult): boolean {
  return result.exitCode === 0 && result.signal === null && !result.timedOut && !result.cancelled;
}

function processDiagnostic(
  result: ProcessResult,
  stage: "compile" | "vulnerable" | "fixed",
  candidate: QueryCandidate,
  runId: QueryExecutionRequest["runId"],
  failureCode: "QUERY_COMPILE_FAILED" | "QUERY_ANALYZE_FAILED",
): QueryDiagnostic | undefined {
  if (successful(result)) {
    return undefined;
  }
  const code = result.cancelled ? "QUERY_CANCELLED" : result.timedOut ? "QUERY_TIMEOUT" : failureCode;
  return {
    schema_version: CONTRACTS_VERSION,
    code,
    severity: "error",
    message: result.cancelled
      ? "CodeQL query execution was cancelled"
      : result.timedOut
        ? "CodeQL query execution timed out"
        : `CodeQL ${stage} failed`,
    retryable: result.timedOut || result.signal !== null,
    candidate_id: candidate.candidate_id,
    run_id: runId,
    stage,
    details: {
      exitCode: result.exitCode,
      signal: result.signal,
      stdout: sanitizeOutput(result.stdout),
      stderr: sanitizeOutput(result.stderr),
      stdoutTruncated: result.stdoutTruncated,
      stderrTruncated: result.stderrTruncated,
    },
  };
}

function summarizeSarif(value: unknown): {
  result_count: number;
  code_flow_count: number;
  rule_ids: string[];
  locations: QueryLocation[];
  flow_evidence: QueryFlowEvidence[];
  semantic_matches: QuerySemanticMatch[];
} {
  if (typeof value !== "object" || value === null) {
    return { result_count: 0, code_flow_count: 0, rule_ids: [], locations: [], flow_evidence: [], semantic_matches: [] };
  }
  const root = value as Record<string, unknown>;
  const runs = Array.isArray(root.runs) ? root.runs : [];
  const results: unknown[] = [];
  for (const run of runs) {
    if (typeof run !== "object" || run === null) {
      continue;
    }
    const runResults = (run as Record<string, unknown>).results;
    if (Array.isArray(runResults)) {
      results.push(...runResults);
    }
  }
  const ruleIds = new Set<string>();
  const semanticMatches = new Map<string, QuerySemanticMatch>();
  const locations: QueryLocation[] = [];
  const flowEvidence: QueryFlowEvidence[] = [];
  let codeFlowCount = 0;
  for (const result of results) {
    if (typeof result !== "object" || result === null) {
      continue;
    }
    const record = result as Record<string, unknown>;
    const flowEvidenceStart = flowEvidence.length;
    if (typeof record.ruleId === "string" && record.ruleId.length > 0) {
      ruleIds.add(record.ruleId);
    }
    if (Array.isArray(record.codeFlows) && record.codeFlows.length > 0) {
      codeFlowCount += 1;
      for (const codeFlow of record.codeFlows) {
        const path: QueryLocation[] = [];
        const messages: Array<{ label: string; location: QueryLocation }> = [];
        if (typeof codeFlow === "object" && codeFlow !== null) {
          const threads = (codeFlow as Record<string, unknown>).threadFlows;
          if (Array.isArray(threads)) {
            for (const thread of threads) {
              if (typeof thread !== "object" || thread === null) {
                continue;
              }
              const flowLocations = (thread as Record<string, unknown>).locations;
              if (!Array.isArray(flowLocations)) {
                continue;
              }
              for (const flowLocation of flowLocations) {
                if (typeof flowLocation !== "object" || flowLocation === null) {
                  continue;
                }
                const flowRecord = flowLocation as Record<string, unknown>;
                const parsed = parseLocation(flowRecord.location ?? flowLocation);
                if (parsed === undefined) {
                  continue;
                }
                path.push(parsed);
                const message = flowRecord.message;
                if (typeof message === "object" && message !== null && typeof (message as Record<string, unknown>).text === "string") {
                  messages.push({ label: (message as Record<string, unknown>).text as string, location: parsed });
                }
              }
            }
          }
        }
        const evidence: QueryFlowEvidence = {
          path,
          ...(path[0] === undefined ? {} : { source: path[0] }),
          ...(path[path.length - 1] === undefined ? {} : { sink: path[path.length - 1] }),
        };
        flowEvidence.push(evidence);
        for (const item of messages) {
          const normalized = item.label.trim();
          if (normalized.length === 0) {
            continue;
          }
          const lower = normalized.toLowerCase();
          const role = lower.includes("sink") ? "sink" : lower.includes("source") ? "source" : "message";
          const key = `${role}:${normalized}`;
          const previous = semanticMatches.get(key);
          semanticMatches.set(key, {
            role,
            label: normalized,
            locations: [...(previous?.locations ?? []), item.location],
          });
        }
      }
    }
    const resultLocations = record.locations;
    const parsedResultLocations: QueryLocation[] = [];
    if (Array.isArray(resultLocations)) {
      for (const location of resultLocations) {
        const parsed = parseLocation(location);
        if (parsed !== undefined) {
          locations.push(parsed);
          parsedResultLocations.push(parsed);
        }
      }
    }
    if (parsedResultLocations[0] !== undefined) {
      for (let index = flowEvidenceStart; index < flowEvidence.length; index += 1) {
        const evidence = flowEvidence[index];
        if (evidence !== undefined) {
          flowEvidence[index] = { ...evidence, result_location: parsedResultLocations[0] };
        }
      }
    }
  }
  return {
    result_count: results.length,
    code_flow_count: codeFlowCount,
    rule_ids: [...ruleIds].sort(),
    locations,
    flow_evidence: flowEvidence,
    semantic_matches: [...semanticMatches.values()].sort((left, right) => left.label.localeCompare(right.label)),
  };
}

function parseLocation(value: unknown): QueryLocation | undefined {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }
  const physical = (value as Record<string, unknown>).physicalLocation;
  if (typeof physical !== "object" || physical === null) {
    return undefined;
  }
  const artifact = (physical as Record<string, unknown>).artifactLocation;
  const region = (physical as Record<string, unknown>).region;
  if (typeof artifact !== "object" || artifact === null || typeof region !== "object" || region === null) {
    return undefined;
  }
  const uri = (artifact as Record<string, unknown>).uri;
  const startLine = (region as Record<string, unknown>).startLine;
  if (typeof uri !== "string" || typeof startLine !== "number" || !Number.isInteger(startLine) || startLine < 1) {
    return undefined;
  }
  const startColumn = (region as Record<string, unknown>).startColumn;
  const endLine = (region as Record<string, unknown>).endLine;
  const endColumn = (region as Record<string, unknown>).endColumn;
  return {
    file: uri,
    start_line: startLine,
    ...(typeof startColumn === "number" && Number.isInteger(startColumn) && startColumn > 0 ? { start_column: startColumn } : {}),
    ...(typeof endLine === "number" && Number.isInteger(endLine) && endLine > 0 ? { end_line: endLine } : {}),
    ...(typeof endColumn === "number" && Number.isInteger(endColumn) && endColumn > 0 ? { end_column: endColumn } : {}),
  };
}

export { summarizeSarif };
