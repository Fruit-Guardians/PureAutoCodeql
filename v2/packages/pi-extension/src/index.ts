import type {
  AgentToolResult,
  ExtensionAPI,
  ExtensionCommandContext,
  ExtensionContext,
} from "@earendil-works/pi-coding-agent";
import {
  asDomainError,
  CodeqlQueryToolInputSchema,
  CodeqlDatabaseToolInputSchema,
  CodeqlWorkflowToolInputSchema,
  DomainError,
  parseSchema,
  type DatabaseResult,
  type DoctorResult,
  type DomainErrorRecord,
  type QueryPackManifest,
  type QueryVerification,
  type QueryWorkflowStatus,
} from "@pure-auto-codeql/contracts";
import { createLocalApplication } from "@pure-auto-codeql/codeql-runner";
import type { ApplicationApi } from "@pure-auto-codeql/core";

type ToolDetails = DoctorResult | DatabaseResult | QueryWorkflowStatus | QueryVerification | QueryPackManifest | DomainErrorRecord;

export default function pureAutoCodeqlExtension(pi: ExtensionAPI): void {
  const runsDir = process.env.PURE_AUTO_CODEQL_V2_RUNS_DIR;
  const application = runsDir === undefined
    ? createLocalApplication({ cwd: process.cwd() })
    : createLocalApplication({ cwd: process.cwd(), runsDir });

  pi.on("session_shutdown", async () => {
    await application.close();
  });

  pi.registerCommand("codeql-doctor", {
    description: "Check the local CodeQL CLI and available extractors",
    handler: async (_args: string, ctx: ExtensionCommandContext) => {
      await showResult(ctx, () => application.doctor());
    },
  });

  pi.registerCommand("codeql-status", {
    description: "Show a persisted V2 run manifest",
    handler: async (args: string, ctx: ExtensionCommandContext) => {
      const runId = args.trim();
      if (runId.length === 0) {
        ctx.ui.notify("Usage: /codeql-status <run-id>", "warning");
        return;
      }
      await showResult(ctx, () => application.status(runId));
    },
  });

  pi.registerTool({
    name: "codeql_database",
    label: "CodeQL database",
    description: "Read-only CodeQL doctor, database inspect, or database validate operation.",
    promptSnippet: "Read-only CodeQL environment/database inspection",
    parameters: CodeqlDatabaseToolInputSchema,
    execute: async (
      _toolCallId: string,
      rawParams: unknown,
      signal: AbortSignal | undefined,
      _onUpdate: unknown,
      _ctx: ExtensionContext,
    ): Promise<AgentToolResult<ToolDetails>> => {
      try {
        const params = parseSchema(CodeqlDatabaseToolInputSchema, rawParams, "codeql_database input");
        const result = await executeDatabaseAction(application, params.action, params.path, signal);
        return toolSuccess(result);
      } catch (error: unknown) {
        throw asDomainError(error);
      }
    },
  });

  pi.registerTool({
    name: "codeql_workflow",
    label: "CodeQL workflow",
    description: "Start, inspect, or finalize the persisted Python CodeQL query workflow.",
    promptSnippet: "Persisted Python CodeQL query workflow",
    parameters: CodeqlWorkflowToolInputSchema,
    execute: async (
      _toolCallId: string,
      rawParams: unknown,
      signal: AbortSignal | undefined,
      _onUpdate: unknown,
      _ctx: ExtensionContext,
    ): Promise<AgentToolResult<ToolDetails>> => {
      try {
        const params = parseSchema(CodeqlWorkflowToolInputSchema, rawParams, "codeql_workflow input");
        if (params.action === "start") {
          if (params.spec === undefined) {
            throw new DomainError("INVALID_INPUT", "input", "workflow start requires spec", false);
          }
          return toolSuccess(await application.workflowStart(params.spec, signal === undefined ? {} : { signal }));
        }
        if (params.run_id === undefined) {
          throw new DomainError("INVALID_INPUT", "input", `workflow ${params.action} requires run_id`, false, { action: params.action });
        }
        return params.action === "status"
          ? toolSuccess(await application.workflowStatus(params.run_id))
          : toolSuccess(await application.workflowFinalize(params.run_id, signal === undefined ? {} : { signal }));
      } catch (error: unknown) {
        throw asDomainError(error);
      }
    },
  });

  pi.registerTool({
    name: "codeql_query",
    label: "CodeQL query",
    description: "Compile, execute, and differential-verify a structured Python CodeQL candidate.",
    promptSnippet: "Verify a generated Python CodeQL candidate",
    parameters: CodeqlQueryToolInputSchema,
    execute: async (
      _toolCallId: string,
      rawParams: unknown,
      signal: AbortSignal | undefined,
      _onUpdate: unknown,
      _ctx: ExtensionContext,
    ): Promise<AgentToolResult<ToolDetails>> => {
      try {
        const params = parseSchema(CodeqlQueryToolInputSchema, rawParams, "codeql_query input");
        return toolSuccess(await application.queryVerify(
          params.run_id,
          params.candidate,
          signal === undefined ? {} : { signal },
        ));
      } catch (error: unknown) {
        throw asDomainError(error);
      }
    },
  });
}

async function executeDatabaseAction(
  application: ApplicationApi,
  action: "doctor" | "inspect" | "validate",
  path: string | undefined,
  signal: AbortSignal | undefined,
): Promise<DoctorResult | DatabaseResult> {
  if (action === "doctor") {
    return application.doctor(signal === undefined ? {} : { signal });
  }
  if (path === undefined) {
    throw new DomainError("INVALID_INPUT", "input", `The ${action} action requires path`, false, { action });
  }
  return action === "inspect"
    ? application.databaseInspect(path, signal === undefined ? {} : { signal })
    : application.databaseValidate(path, signal === undefined ? {} : { signal });
}

async function showResult(
  ctx: ExtensionCommandContext,
  operation: () => Promise<DoctorResult | DatabaseResult | import("@pure-auto-codeql/contracts").RunManifest>,
): Promise<void> {
  try {
    const result = await operation();
    ctx.ui.notify(JSON.stringify({ ok: true, result }, null, 2), "info");
  } catch (error: unknown) {
    ctx.ui.notify(JSON.stringify({ ok: false, error: asDomainError(error).toRecord() }, null, 2), "error");
  }
}

function toolSuccess(details: ToolDetails): AgentToolResult<ToolDetails> {
  return {
    content: [{ type: "text", text: JSON.stringify({ ok: true, result: details }) }],
    details,
  };
}
