import { describe, expect, it } from "vitest";

import {
  CONTRACTS_VERSION,
  DomainError,
  QueryCandidateSchema,
  parseSchema,
  type QueryVerification,
  type VulnerabilitySpec,
} from "@pure-auto-codeql/contracts";
import {
  Application,
  type CodeqlOperationOptions,
  type QueryExecutionPort,
  type QueryExecutionRequest,
  type QueryExecutionResult,
} from "@pure-auto-codeql/core";

import { FixedClock, FixedIdGenerator, MemoryArtifactStore, FakeCodeqlPort } from "./helpers.js";

const spec: VulnerabilitySpec = {
  schema_version: CONTRACTS_VERSION,
  spec_id: "python-command-injection",
  language: "python",
  cwe: "CWE-078",
  vulnerability_description: "Environment-controlled input reaches os.system.",
  patch_description: "Remove the tainted flow before shell execution.",
  vulnerable_database: { path: "/isolated/vulnerable", language: "python" },
  fixed_database: { path: "/isolated/fixed", language: "python" },
  validation: {
    vulnerable_min_results: 1,
    vulnerable_max_results: 1,
    fixed_min_results: 0,
    fixed_max_results: 0,
    must_have_code_flow: true,
    source: { label: "source", description: "os.getenv" },
    sink: { label: "sink", description: "os.system" },
  },
  max_rounds: 3,
  timeout_ms: 30_000,
  created_at: "2026-08-24T00:00:00.000Z",
  input_provenance: "golden_fixture",
  reference_query_excluded: true,
  provenance: {
    fixture: "test/golden/python_command_injection",
    license: "repository fixture; see repository license",
    source: "PureAutoCodeQL V1 Golden Cases",
  },
};

function candidate(id: string, round = 1): unknown {
  return {
    schema_version: CONTRACTS_VERSION,
    candidate_id: id,
    query_id: id,
    spec_id: spec.spec_id,
    language: "python",
    ql_text: "import python\nfrom DataFlow::Node source, DataFlow::Node sink\nselect sink, source, sink, \"flow\"",
    round,
    origin: "test",
  };
}

class FakeQueryExecution implements QueryExecutionPort {
  shouldCancel = false;
  delayMs = 0;
  flowSourceLine = 5;
  flowSinkLine = 6;
  readonly requests: QueryExecutionRequest[] = [];

  async execute(request: QueryExecutionRequest, _options: CodeqlOperationOptions): Promise<QueryExecutionResult> {
    this.requests.push(request);
    if (this.shouldCancel) {
      throw new DomainError("PROCESS_CANCELLED", "process", "cancelled", false);
    }
    if (this.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    }
    const failed = request.candidate.ql_text.includes("FAIL");
    return {
      compile: { status: failed ? "failed" : "passed", elapsed_ms: 2 },
      vulnerable: {
        database: "vulnerable",
        status: failed ? "failed" : "passed",
        result_count: failed ? 0 : 1,
        code_flow_count: failed ? 0 : 1,
        rule_ids: ["test-rule"],
        locations: [{ file: "app.py", start_line: this.flowSourceLine }],
        flow_evidence: [{
          path: [{ file: "app.py", start_line: this.flowSourceLine }, { file: "app.py", start_line: this.flowSinkLine }],
          source: { file: "app.py", start_line: this.flowSourceLine },
          sink: { file: "app.py", start_line: this.flowSinkLine },
        }],
        semantic_matches: [
          { role: "source", label: "source", locations: [{ file: "app.py", start_line: this.flowSourceLine }] },
          { role: "sink", label: "sink", locations: [{ file: "app.py", start_line: this.flowSinkLine }] },
        ],
        elapsed_ms: 3,
      },
      fixed: {
        database: "fixed",
        status: failed ? "failed" : "passed",
        result_count: failed ? 0 : 0,
        code_flow_count: 0,
        rule_ids: [],
        locations: [],
        flow_evidence: [],
        semantic_matches: [],
        elapsed_ms: 3,
      },
      diagnostics: [],
      elapsedMs: 8,
    };
  }
}

describe("M2 Python query workflow", () => {
  it("persists a passing differential verification and emits a replayable Query Pack", async () => {
    const artifacts = new MemoryArtifactStore();
    const queries = new FakeQueryExecution();
    const app = new Application({
      codeql: new FakeCodeqlPort(),
      queries,
      artifacts,
      clock: new FixedClock(),
      ids: new FixedIdGenerator("run_m2pass"),
    });

    const started = await app.workflowStart(spec);
    expect(started.run.status).toBe("running");
    const verified = await app.queryVerify("run_m2pass", candidate("candidate-pass"));
    expect(verified.status).toBe("passed");
    expect(verified.verification_level).toBe("differential");
    expect(verified.vulnerable.code_flow_count).toBe(1);
    expect(verified.fixed.result_count).toBe(0);

    const pack = await app.workflowFinalize("run_m2pass");
    expect(pack.files.query).toBe("query.ql");
    expect(pack.files.candidate).toBe("candidate.json");
    expect(pack.files.evidence).toBe("evidence.json");
    expect(pack.files.reproduce).toBe("REPRODUCE.md");
    expect(pack.files.manifest).toBe("query-pack-manifest.json");
    expect(artifacts.artifacts.has("run_m2pass/query-pack/evidence.json")).toBe(true);
    expect(artifacts.artifacts.has("run_m2pass/query-pack/REPRODUCE.md")).toBe(true);
    expect(pack.replay.vulnerable).toContain("--output=vulnerable.sarif");
    const status = await app.workflowStatus("run_m2pass");
    expect(status.run.status).toBe("completed");
    expect(status.pack?.pack_id).toBe(pack.pack_id);
    expect(queries.requests).toHaveLength(1);
  });

  it("returns structured revision diagnostics without consuming a second workflow", async () => {
    const artifacts = new MemoryArtifactStore();
    const app = new Application({
      codeql: new FakeCodeqlPort(),
      queries: new FakeQueryExecution(),
      artifacts,
      clock: new FixedClock(),
      ids: new FixedIdGenerator("run_m2diag"),
    });
    await app.workflowStart(spec);
    const failed = await app.queryVerify("run_m2diag", {
      ...parseSchema(QueryCandidateSchema, candidate("candidate-fail"), "candidate"),
      ql_text: "FAIL",
    });
    expect(failed.status).toBe("failed");
    expect(failed.diagnostics.some((item) => item.code === "QUERY_COMPILE_FAILED")).toBe(true);
    expect((await app.workflowStatus("run_m2diag")).run.status).toBe("running");
  });

  it("persists cancellation and does not finalize it as a successful pack", async () => {
    const artifacts = new MemoryArtifactStore();
    const queries = new FakeQueryExecution();
    queries.shouldCancel = true;
    const app = new Application({
      codeql: new FakeCodeqlPort(),
      queries,
      artifacts,
      clock: new FixedClock(),
      ids: new FixedIdGenerator("run_m2cancel"),
    });
    await app.workflowStart(spec);
    await expect(app.queryVerify("run_m2cancel", candidate("candidate-cancel"))).rejects.toMatchObject({
      code: "PROCESS_CANCELLED",
      details: { runId: "run_m2cancel" },
    });
    await expect(app.workflowFinalize("run_m2cancel")).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });
  });

  it("propagates workflow-start cancellation and persists the run id", async () => {
    const codeql = new FakeCodeqlPort();
    codeql.inspectDelayMs = 100;
    const app = new Application({
      codeql,
      queries: new FakeQueryExecution(),
      artifacts: new MemoryArtifactStore(),
      clock: new FixedClock(),
      ids: new FixedIdGenerator("run_m2startcancel"),
    });
    const controller = new AbortController();
    const starting = app.workflowStart(spec, { signal: controller.signal, timeoutMs: 1000 });
    setTimeout(() => controller.abort(), 5);
    await expect(starting).rejects.toMatchObject({ code: "PROCESS_CANCELLED", details: { runId: "run_m2startcancel" } });
    expect((await app.status("run_m2startcancel")).status).toBe("cancelled");
    expect(codeql.inspectedPaths).toHaveLength(1);
  });

  it("cancels a waiter without cancelling the operation that already owns the lease", async () => {
    const queries = new FakeQueryExecution();
    queries.delayMs = 40;
    const app = new Application({
      codeql: new FakeCodeqlPort(),
      queries,
      artifacts: new MemoryArtifactStore(),
      clock: new FixedClock(),
      ids: new FixedIdGenerator("run_m2waitcancel"),
    });
    await app.workflowStart(spec);
    const first = app.queryVerify("run_m2waitcancel", candidate("candidate-owner"));
    await new Promise((resolve) => setTimeout(resolve, 5));
    const controller = new AbortController();
    const waiter = app.queryVerify("run_m2waitcancel", candidate("candidate-waiter"), { signal: controller.signal, timeoutMs: 1000 });
    setTimeout(() => controller.abort(), 5);
    await expect(waiter).rejects.toMatchObject({ code: "PROCESS_CANCELLED", details: { runId: "run_m2waitcancel", waitingForWorkflowLease: true } });
    await expect(first).resolves.toMatchObject({ passed: true });
    expect((await app.workflowStatus("run_m2waitcancel")).run.status).toBe("checkpointed");
  });

  it("marks a single-database run as reproduced rather than differential", async () => {
    const singleDatabaseSpec = { ...spec, fixed_database: undefined };
    const app = new Application({
      codeql: new FakeCodeqlPort(),
      queries: new FakeQueryExecution(),
      artifacts: new MemoryArtifactStore(),
      clock: new FixedClock(),
      ids: new FixedIdGenerator("run_m2single"),
    });
    await app.workflowStart(singleDatabaseSpec);
    const verification = await app.queryVerify("run_m2single", candidate("candidate-single"));
    expect(verification.passed).toBe(true);
    expect(verification.verification_level).toBe("reproduced");
    expect(verification.fixed.status).toBe("not_run");
    expect(verification.diagnostics.some((item) => item.code === "QUERY_DIFFERENTIAL_NOT_RUN")).toBe(true);
  });

  it("rejects a fourth candidate deterministically after the three-round budget", async () => {
    const app = new Application({
      codeql: new FakeCodeqlPort(),
      queries: new FakeQueryExecution(),
      artifacts: new MemoryArtifactStore(),
      clock: new FixedClock(),
      ids: new FixedIdGenerator("run_m2budget"),
    });
    await app.workflowStart(spec);
    await app.queryVerify("run_m2budget", candidate("candidate-budget-1", 1));
    await app.queryVerify("run_m2budget", candidate("candidate-budget-2", 2));
    await app.queryVerify("run_m2budget", candidate("candidate-budget-3", 3));
    await expect(app.queryVerify("run_m2budget", candidate("candidate-budget-4", 3))).rejects.toMatchObject({
      code: "QUERY_BUDGET_EXCEEDED",
    });
  });

  it("serializes concurrent candidates without losing state or leaking a filesystem lock error", async () => {
    const artifacts = new MemoryArtifactStore();
    const queries = new FakeQueryExecution();
    queries.delayMs = 2;
    const app = new Application({
      codeql: new FakeCodeqlPort(),
      queries,
      artifacts,
      clock: new FixedClock(),
      ids: new FixedIdGenerator("run_m2concurrency"),
    });
    await app.workflowStart(spec);
    const results = await Promise.allSettled(Array.from({ length: 24 }, (_, index) =>
      app.queryVerify("run_m2concurrency", candidate(`candidate-concurrent-${index + 1}`))));
    expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(3);
    expect(results.filter((item) => item.status === "rejected").every((item) =>
      item.reason?.code === "QUERY_BUDGET_EXCEEDED")).toBe(true);
    const status = await app.workflowStatus("run_m2concurrency");
    expect(status.candidates).toHaveLength(3);
    expect(status.verifications).toHaveLength(3);
    expect(queries.requests).toHaveLength(3);
  });

  it("makes candidate identity idempotent and rejects changed content before CodeQL", async () => {
    const queries = new FakeQueryExecution();
    const app = new Application({
      codeql: new FakeCodeqlPort(),
      queries,
      artifacts: new MemoryArtifactStore(),
      clock: new FixedClock(),
      ids: new FixedIdGenerator("run_m2idempotent"),
    });
    await app.workflowStart(spec);
    const first = await app.queryVerify("run_m2idempotent", candidate("candidate-idempotent"));
    const replay = await app.queryVerify("run_m2idempotent", candidate("candidate-idempotent"));
    expect(replay.verification_id).toBe(first.verification_id);
    expect(queries.requests).toHaveLength(1);
    await expect(app.queryVerify("run_m2idempotent", {
      ...parseSchema(QueryCandidateSchema, candidate("candidate-idempotent"), "candidate"),
      ql_text: "changed query",
    })).rejects.toMatchObject({ code: "QUERY_INVALID_CANDIDATE" });
    expect(queries.requests).toHaveLength(1);
  });

  it("rejects a result whose flow endpoints do not match the declared Source/Sink", async () => {
    const queries = new FakeQueryExecution();
    queries.flowSinkLine = 99;
    const strictSpec = {
      ...spec,
      validation: {
        ...spec.validation,
        source: { label: "source", description: "os.getenv", file: "app.py", line: 5 },
        sink: { label: "sink", description: "os.system", file: "app.py", line: 6 },
      },
    };
    const app = new Application({
      codeql: new FakeCodeqlPort(),
      queries,
      artifacts: new MemoryArtifactStore(),
      clock: new FixedClock(),
      ids: new FixedIdGenerator("run_m2semantic"),
    });
    await app.workflowStart(strictSpec);
    const verification = await app.queryVerify("run_m2semantic", candidate("candidate-semantic"));
    expect(verification.passed).toBe(false);
    expect(verification.diagnostics.some((item) => item.code === "QUERY_SEMANTIC_MISMATCH")).toBe(true);
  });

  it.each([
    ["wrong source", 99, 6],
    ["reversed direction", 6, 5],
  ])("rejects a %s flow even when result and flow counts pass", async (_label, sourceLine, sinkLine) => {
    const queries = new FakeQueryExecution();
    queries.flowSourceLine = sourceLine;
    queries.flowSinkLine = sinkLine;
    const strictSpec = {
      ...spec,
      validation: {
        ...spec.validation,
        source: { label: "source", description: "os.getenv", file: "app.py", line: 5 },
        sink: { label: "sink", description: "os.system", file: "app.py", line: 6 },
      },
    };
    const app = new Application({
      codeql: new FakeCodeqlPort(),
      queries,
      artifacts: new MemoryArtifactStore(),
      clock: new FixedClock(),
      ids: new FixedIdGenerator(`run_m2_semantic_${String(sourceLine)}_${String(sinkLine)}`),
    });
    const runId = `run_m2_semantic_${String(sourceLine)}_${String(sinkLine)}`;
    await app.workflowStart(strictSpec);
    const verification = await app.queryVerify(runId, candidate(`candidate-semantic-${sourceLine}-${sinkLine}`));
    expect(verification.vulnerable.result_count).toBe(1);
    expect(verification.vulnerable.code_flow_count).toBe(1);
    expect(verification.passed).toBe(false);
    expect(verification.diagnostics.some((item) => item.code === "QUERY_SEMANTIC_MISMATCH")).toBe(true);
  });
});
