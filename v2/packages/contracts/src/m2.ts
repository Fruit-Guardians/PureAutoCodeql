import { Type, type Static } from "typebox";

import { CONTRACTS_VERSION, DomainErrorSchema } from "./errors.js";
import { RunIdSchema, VerificationLevelSchema } from "./schemas.js";

export const PythonLanguageSchema = Type.Literal("python");
export type PythonLanguage = Static<typeof PythonLanguageSchema>;

export const QueryDatabaseRefSchema = Type.Object(
  {
    path: Type.String({ minLength: 1 }),
    canonical_path: Type.Optional(Type.String({ minLength: 1 })),
    language: Type.Optional(Type.String({ minLength: 1 })),
    fingerprint: Type.Optional(Type.String({ minLength: 1 })),
    codeql_version: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);
export type QueryDatabaseRef = Static<typeof QueryDatabaseRefSchema>;

export const QuerySemanticExpectationSchema = Type.Object(
  {
    label: Type.String({ minLength: 1 }),
    description: Type.String({ minLength: 1 }),
    file: Type.Optional(Type.String({ minLength: 1 })),
    line: Type.Optional(Type.Integer({ minimum: 1 })),
    symbol: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);
export type QuerySemanticExpectation = Static<typeof QuerySemanticExpectationSchema>;

export const QueryValidationPolicySchema = Type.Object(
  {
    vulnerable_min_results: Type.Integer({ minimum: 0 }),
    vulnerable_max_results: Type.Integer({ minimum: 0 }),
    fixed_min_results: Type.Integer({ minimum: 0 }),
    fixed_max_results: Type.Integer({ minimum: 0 }),
    must_have_code_flow: Type.Boolean(),
    expected_rule_ids: Type.Optional(Type.Array(Type.String({ minLength: 1 }))),
    source: Type.Optional(QuerySemanticExpectationSchema),
    sink: Type.Optional(QuerySemanticExpectationSchema),
  },
  { additionalProperties: false },
);
export type QueryValidationPolicy = Static<typeof QueryValidationPolicySchema>;

export const VulnerabilitySpecSchema = Type.Object(
  {
    schema_version: Type.Literal(CONTRACTS_VERSION),
    spec_id: Type.String({ pattern: "^[a-z0-9][a-z0-9._-]{2,127}$" }),
    language: PythonLanguageSchema,
    cwe: Type.String({ minLength: 1 }),
    vulnerability_description: Type.Optional(Type.String({ minLength: 1 })),
    patch_description: Type.Optional(Type.String({ minLength: 1 })),
    vulnerable_database: QueryDatabaseRefSchema,
    fixed_database: Type.Optional(QueryDatabaseRefSchema),
    validation: QueryValidationPolicySchema,
    max_rounds: Type.Integer({ minimum: 1, maximum: 3 }),
    timeout_ms: Type.Integer({ minimum: 1 }),
    created_at: Type.String({ minLength: 1 }),
    input_provenance: Type.Union([Type.Literal("user_provided"), Type.Literal("golden_fixture")]),
    reference_query_excluded: Type.Literal(true),
    platform: Type.Optional(Type.String({ minLength: 1 })),
    extractor_prerequisites: Type.Optional(Type.Array(Type.String({ minLength: 1 }))),
    provenance: Type.Object(
      {
        fixture: Type.String({ minLength: 1 }),
        license: Type.String({ minLength: 1 }),
        source: Type.String({ minLength: 1 }),
      },
      { additionalProperties: false },
    ),
  },
  { additionalProperties: false },
);
export type VulnerabilitySpec = Static<typeof VulnerabilitySpecSchema>;

export const QueryCandidateOriginSchema = Type.Union([
  Type.Literal("pi_generated"),
  Type.Literal("pi_revised"),
  Type.Literal("cli"),
  Type.Literal("test"),
]);
export type QueryCandidateOrigin = Static<typeof QueryCandidateOriginSchema>;

export const QueryCandidateSchema = Type.Object(
  {
    schema_version: Type.Literal(CONTRACTS_VERSION),
    candidate_id: Type.String({ pattern: "^[a-z0-9][a-z0-9._-]{2,127}$" }),
    query_id: Type.String({ pattern: "^[a-z0-9][a-z0-9._-]{2,127}$" }),
    spec_id: Type.String({ pattern: "^[a-z0-9][a-z0-9._-]{2,127}$" }),
    language: PythonLanguageSchema,
    ql_text: Type.String({ minLength: 1 }),
    round: Type.Integer({ minimum: 1, maximum: 3 }),
    origin: QueryCandidateOriginSchema,
    candidate_digest: Type.Optional(Type.String({ pattern: "^[a-f0-9]{16}$" })),
    parent_candidate_id: Type.Optional(Type.String({ minLength: 1 })),
    rationale: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);
export type QueryCandidate = Static<typeof QueryCandidateSchema>;

export const QueryDiagnosticCodeSchema = Type.Union([
  Type.Literal("QUERY_INPUT_INVALID"),
  Type.Literal("QUERY_COMPILE_FAILED"),
  Type.Literal("QUERY_ANALYZE_FAILED"),
  Type.Literal("QUERY_RESULT_MISMATCH"),
  Type.Literal("QUERY_CODE_FLOW_MISSING"),
  Type.Literal("QUERY_FIXED_DATABASE_MISMATCH"),
  Type.Literal("QUERY_TIMEOUT"),
  Type.Literal("QUERY_CANCELLED"),
  Type.Literal("QUERY_PACK_INCOMPLETE"),
  Type.Literal("QUERY_EMPTY_RESULT"),
  Type.Literal("QUERY_VULNERABLE_EXPECTATION_FAILED"),
  Type.Literal("QUERY_FIXED_FALSE_POSITIVE"),
  Type.Literal("QUERY_DIFFERENTIAL_NOT_RUN"),
  Type.Literal("QUERY_INVALID_CANDIDATE"),
  Type.Literal("QUERY_SEMANTIC_MISMATCH"),
  Type.Literal("QUERY_PROCESS_TIMEOUT"),
  Type.Literal("QUERY_PROCESS_CANCELLED"),
  Type.Literal("QUERY_PROCESS_CRASHED"),
]);
export type QueryDiagnosticCode = Static<typeof QueryDiagnosticCodeSchema>;

export const QueryDiagnosticSchema = Type.Object(
  {
    schema_version: Type.Literal(CONTRACTS_VERSION),
    code: QueryDiagnosticCodeSchema,
    severity: Type.Union([Type.Literal("info"), Type.Literal("warning"), Type.Literal("error")]),
    message: Type.String({ minLength: 1 }),
    retryable: Type.Boolean(),
    candidate_id: Type.Optional(Type.String({ minLength: 1 })),
    run_id: Type.Optional(RunIdSchema),
    stage: Type.Optional(Type.Union([Type.Literal("compile"), Type.Literal("vulnerable"), Type.Literal("fixed"), Type.Literal("finalize")])),
    details: Type.Record(Type.String(), Type.Unknown()),
  },
  { additionalProperties: false },
);
export type QueryDiagnostic = Static<typeof QueryDiagnosticSchema>;

export const QueryLocationSchema = Type.Object(
  {
    file: Type.String({ minLength: 1 }),
    start_line: Type.Integer({ minimum: 1 }),
    start_column: Type.Optional(Type.Integer({ minimum: 1 })),
    end_line: Type.Optional(Type.Integer({ minimum: 1 })),
    end_column: Type.Optional(Type.Integer({ minimum: 1 })),
  },
  { additionalProperties: false },
);
export type QueryLocation = Static<typeof QueryLocationSchema>;

export const QuerySemanticMatchSchema = Type.Object(
  {
    role: Type.Union([Type.Literal("source"), Type.Literal("sink"), Type.Literal("message")]),
    label: Type.String({ minLength: 1 }),
    locations: Type.Array(QueryLocationSchema),
  },
  { additionalProperties: false },
);
export type QuerySemanticMatch = Static<typeof QuerySemanticMatchSchema>;

export const QueryFlowEvidenceSchema = Type.Object(
  {
    path: Type.Array(QueryLocationSchema, { maxItems: 128 }),
    source: Type.Optional(QueryLocationSchema),
    sink: Type.Optional(QueryLocationSchema),
    result_location: Type.Optional(QueryLocationSchema),
  },
  { additionalProperties: false },
);
export type QueryFlowEvidence = Static<typeof QueryFlowEvidenceSchema>;

export const QueryDatabaseObservationSchema = Type.Object(
  {
    database: Type.Union([Type.Literal("vulnerable"), Type.Literal("fixed")]),
    status: Type.Union([Type.Literal("passed"), Type.Literal("failed"), Type.Literal("not_run")]),
    result_count: Type.Integer({ minimum: 0 }),
    code_flow_count: Type.Integer({ minimum: 0 }),
    rule_ids: Type.Array(Type.String({ minLength: 1 })),
    locations: Type.Array(QueryLocationSchema),
    flow_evidence: Type.Array(QueryFlowEvidenceSchema),
    semantic_matches: Type.Array(QuerySemanticMatchSchema),
    artifact_path: Type.Optional(Type.String({ minLength: 1 })),
    elapsed_ms: Type.Integer({ minimum: 0 }),
  },
  { additionalProperties: false },
);
export type QueryDatabaseObservation = Static<typeof QueryDatabaseObservationSchema>;

export const QueryCompileObservationSchema = Type.Object(
  {
    status: Type.Union([Type.Literal("passed"), Type.Literal("failed")]),
    elapsed_ms: Type.Integer({ minimum: 0 }),
    artifact_path: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);
export type QueryCompileObservation = Static<typeof QueryCompileObservationSchema>;

export const QueryVerificationSchema = Type.Object(
  {
    schema_version: Type.Literal(CONTRACTS_VERSION),
    verification_id: Type.String({ minLength: 1 }),
    run_id: RunIdSchema,
    spec_id: Type.String({ minLength: 1 }),
    candidate_id: Type.String({ minLength: 1 }),
    round: Type.Integer({ minimum: 1, maximum: 3 }),
    status: Type.Union([Type.Literal("passed"), Type.Literal("failed"), Type.Literal("cancelled")]),
    passed: Type.Boolean(),
    verification_level: VerificationLevelSchema,
    compile: QueryCompileObservationSchema,
    vulnerable: QueryDatabaseObservationSchema,
    fixed: QueryDatabaseObservationSchema,
    diagnostics: Type.Array(QueryDiagnosticSchema),
    elapsed_ms: Type.Integer({ minimum: 0 }),
    codeql_cli_version: Type.Optional(Type.String({ minLength: 1 })),
    extractor_info: Type.Optional(Type.String({ minLength: 1 })),
    cancelled: Type.Boolean(),
    timed_out: Type.Boolean(),
  },
  { additionalProperties: false },
);
export type QueryVerification = Static<typeof QueryVerificationSchema>;

export const QueryPackManifestSchema = Type.Object(
  {
    schema_version: Type.Literal(CONTRACTS_VERSION),
    pack_id: Type.String({ minLength: 1 }),
    run_id: RunIdSchema,
    spec_id: Type.String({ minLength: 1 }),
    query_id: Type.String({ minLength: 1 }),
    language: PythonLanguageSchema,
    cwe: Type.String({ minLength: 1 }),
    provenance: Type.String({ minLength: 1 }),
    files: Type.Object(
      {
        query: Type.String({ minLength: 1 }),
        candidate: Type.String({ minLength: 1 }),
        spec: Type.String({ minLength: 1 }),
        verification: Type.String({ minLength: 1 }),
        qlpack: Type.String({ minLength: 1 }),
        evidence: Type.String({ minLength: 1 }),
        reproduce: Type.String({ minLength: 1 }),
        manifest: Type.String({ minLength: 1 }),
      },
      { additionalProperties: false },
    ),
    replay: Type.Object(
      {
        working_directory: Type.String({ minLength: 1 }),
        compile: Type.Array(Type.String()),
        vulnerable: Type.Array(Type.String()),
        fixed: Type.Optional(Type.Array(Type.String())),
        databases: Type.Object(
          {
            vulnerable: Type.String({ minLength: 1 }),
            fixed: Type.Optional(Type.String({ minLength: 1 })),
          },
          { additionalProperties: false },
        ),
      },
      { additionalProperties: false },
    ),
    integrity: Type.Object(
      {
        query: Type.String({ pattern: "^[a-f0-9]{16}$" }),
        candidate: Type.String({ pattern: "^[a-f0-9]{16}$" }),
        spec: Type.String({ pattern: "^[a-f0-9]{16}$" }),
        verification: Type.String({ pattern: "^[a-f0-9]{16}$" }),
      },
      { additionalProperties: false },
    ),
    verification: QueryVerificationSchema,
    created_at: Type.String({ minLength: 1 }),
    platform: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);
export type QueryPackManifest = Static<typeof QueryPackManifestSchema>;

export const QueryWorkflowStatusSchema = Type.Object(
  {
    schema_version: Type.Literal(CONTRACTS_VERSION),
    run: Type.Object(
      {
        runId: RunIdSchema,
        status: Type.String({ minLength: 1 }),
        phase: Type.Optional(Type.String({ minLength: 1 })),
        verificationLevel: Type.String({ minLength: 1 }),
      },
      { additionalProperties: false },
    ),
    spec: VulnerabilitySpecSchema,
    candidates: Type.Array(QueryCandidateSchema),
    verifications: Type.Array(QueryVerificationSchema),
    latest_verification: Type.Optional(QueryVerificationSchema),
    pack: Type.Optional(QueryPackManifestSchema),
  },
  { additionalProperties: false },
);
export type QueryWorkflowStatus = Static<typeof QueryWorkflowStatusSchema>;

export const QueryWorkflowStateSchema = Type.Object(
  {
    schema_version: Type.Literal(CONTRACTS_VERSION),
    spec: VulnerabilitySpecSchema,
    candidates: Type.Array(QueryCandidateSchema),
    verifications: Type.Array(QueryVerificationSchema),
    pack: Type.Optional(QueryPackManifestSchema),
  },
  { additionalProperties: false },
);
export type QueryWorkflowState = Static<typeof QueryWorkflowStateSchema>;

export const QueryWorkflowStartInputSchema = VulnerabilitySpecSchema;
export const QueryVerifyInputSchema = QueryCandidateSchema;
export const QueryWorkflowFinalizeInputSchema = Type.Object(
  { run_id: RunIdSchema },
  { additionalProperties: false },
);

export const CodeqlQueryToolInputSchema = Type.Object(
  {
    action: Type.Literal("verify"),
    run_id: RunIdSchema,
    candidate: QueryCandidateSchema,
  },
  { additionalProperties: false },
);

export const CodeqlWorkflowToolInputSchema = Type.Object(
  {
    action: Type.Union([Type.Literal("start"), Type.Literal("status"), Type.Literal("finalize")]),
    run_id: Type.Optional(RunIdSchema),
    spec: Type.Optional(VulnerabilitySpecSchema),
  },
  { additionalProperties: false },
);

export const QueryFailureRecordSchema = Type.Object(
  {
    schema_version: Type.Literal(CONTRACTS_VERSION),
    error: DomainErrorSchema,
    diagnostic: Type.Optional(QueryDiagnosticSchema),
  },
  { additionalProperties: false },
);
export type QueryFailureRecord = Static<typeof QueryFailureRecordSchema>;

export const M2GoldenUsageSchema = Type.Union([
  Type.Object(
    {
      input_tokens: Type.Number({ minimum: 0 }),
      output_tokens: Type.Number({ minimum: 0 }),
      total_tokens: Type.Number({ minimum: 0 }),
      cache_input_tokens: Type.Optional(Type.Number({ minimum: 0 })),
      cost_usd: Type.Optional(Type.Number({ minimum: 0 })),
    },
    { additionalProperties: false },
  ),
  Type.Object({ status: Type.Literal("unavailable") }, { additionalProperties: false }),
]);
export type M2GoldenUsage = Static<typeof M2GoldenUsageSchema>;

export const M2GoldenRunReportSchema = Type.Object(
  {
    run: Type.Integer({ minimum: 1 }),
    counted: Type.Boolean(),
    success: Type.Boolean(),
    run_id: Type.String({ minLength: 1 }),
    metadata_complete: Type.Boolean(),
    rounds: Type.Array(Type.Object(
      {
        round: Type.Integer({ minimum: 1, maximum: 3 }),
        candidate_digest: Type.String({ pattern: "^[a-f0-9]{16}$" }),
        parent_candidate_id: Type.Optional(Type.String({ minLength: 1 })),
        diagnostics: Type.Array(Type.String({ minLength: 1 })),
        elapsed_ms: Type.Optional(Type.Integer({ minimum: 0 })),
      },
      { additionalProperties: false },
    )),
    diagnostics: Type.Array(Type.String({ minLength: 1 })),
    provider: Type.String({ minLength: 1 }),
    model: Type.String({ minLength: 1 }),
    adapter_version: Type.String({ minLength: 1 }),
    parameters: Type.Record(Type.String(), Type.Union([Type.String(), Type.Number(), Type.Boolean()])),
    usage: M2GoldenUsageSchema,
    generator_calls: Type.Array(Type.Object(
      {
        round: Type.Integer({ minimum: 1, maximum: 3 }),
        input_sha256: Type.String({ pattern: "^[a-f0-9]{64}$" }),
        provider: Type.String({ minLength: 1 }),
        model: Type.String({ minLength: 1 }),
        adapter_version: Type.String({ minLength: 1 }),
        parameters: Type.Record(Type.String(), Type.Union([Type.String(), Type.Number(), Type.Boolean()])),
        usage: M2GoldenUsageSchema,
        elapsed_ms: Type.Integer({ minimum: 0 }),
      },
      { additionalProperties: false },
    )),
    generator_elapsed_ms: Type.Integer({ minimum: 0 }),
    failure_classification: Type.Optional(Type.String({ minLength: 1 })),
    replay: Type.Optional(Type.Object(
      { passed: Type.Boolean(), pack_id: Type.String({ minLength: 1 }) },
      { additionalProperties: false },
    )),
  },
  { additionalProperties: false },
);
export type M2GoldenRunReport = Static<typeof M2GoldenRunReportSchema>;

export const M2GoldenReportSchema = Type.Object(
  {
    report_schema_version: Type.Literal("v2.m2.golden-report/1"),
    evaluator_version: Type.String({ minLength: 1 }),
    status: Type.Union([Type.Literal("passed"), Type.Literal("failed"), Type.Literal("diagnostic")]),
    successes: Type.Integer({ minimum: 0 }),
    counted_runs: Type.Integer({ minimum: 0 }),
    total: Type.Integer({ minimum: 1 }),
    admission: Type.String({ minLength: 1 }),
    runs: Type.Array(M2GoldenRunReportSchema, { minItems: 1 }),
  },
  { additionalProperties: false },
);
export type M2GoldenReport = Static<typeof M2GoldenReportSchema>;
