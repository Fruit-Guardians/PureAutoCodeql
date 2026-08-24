import { describe, expect, it } from "vitest";
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import extension from "@pure-auto-codeql/pi-extension";

interface RegisteredCommand {
  readonly handler: (args: string, context: unknown) => Promise<void>;
}

interface RegisteredTool {
  readonly execute: (...args: unknown[]) => Promise<unknown>;
}

interface FakePi {
  readonly commands: Map<string, RegisteredCommand>;
  readonly tools: Map<string, RegisteredTool>;
  readonly shutdownHandlers: Array<() => Promise<void>>;
}

async function fakeCodeql(root: string): Promise<string> {
  const path = join(root, "fake-codeql");
  await writeFile(path, `#!/bin/sh
if [ "$1" = "version" ]; then echo "CodeQL CLI version 2.17.6"; else printf 'python\\n'; fi
`, "utf8");
  await chmod(path, 0o755);
  return path;
}

function fakeExtensionApi(): FakePi & ExtensionAPI {
  const fake: FakePi = {
    commands: new Map(),
    tools: new Map(),
    shutdownHandlers: [],
  };
  const api = {
    registerCommand: (name: string, options: RegisteredCommand): void => fake.commands.set(name, options),
    registerTool: (tool: { name: string }): void => fake.tools.set(tool.name, tool as unknown as RegisteredTool),
    on: (event: string, handler: () => Promise<void>): void => {
      if (event === "session_shutdown") {
        fake.shutdownHandlers.push(handler);
      }
    },
  };
  return Object.assign(fake, api) as unknown as FakePi & ExtensionAPI;
}

describe("Pi Extension", () => {
  it("registers thin commands/tool and routes tool calls to the shared Application API", async () => {
    const root = await mkdtemp(join(tmpdir(), "pure-auto-codeql-pi-"));
    const previousRunsDir = process.env.PURE_AUTO_CODEQL_V2_RUNS_DIR;
    const previousCodeqlPath = process.env.CODEQL_PATH;
    try {
      process.env.PURE_AUTO_CODEQL_V2_RUNS_DIR = root;
      process.env.CODEQL_PATH = await fakeCodeql(root);
      const pi = fakeExtensionApi();
      extension(pi);
      expect(pi.commands.has("codeql-doctor")).toBe(true);
      expect(pi.commands.has("codeql-status")).toBe(true);
      expect(pi.tools.has("codeql_database")).toBe(true);
      expect(pi.tools.has("codeql_workflow")).toBe(true);
      expect(pi.tools.has("codeql_query")).toBe(true);
      expect(pi.shutdownHandlers).toHaveLength(1);

      const notifications: string[] = [];
      const context = { ui: { notify: (message: string) => notifications.push(message) } } as unknown as ExtensionCommandContext;
      await pi.commands.get("codeql-doctor")?.handler("", context);
      expect(notifications.join("\n")).toContain('"ok": true');

      const toolResult = await pi.tools.get("codeql_database")?.execute(
        "tool-1",
        { action: "doctor" },
        undefined,
        undefined,
        context,
      );
      expect(JSON.stringify(toolResult)).toContain("CodeQL CLI version");
      await expect(pi.tools.get("codeql_database")?.execute(
        "tool-2",
        { action: "inspect" },
        undefined,
        undefined,
        context,
      )).rejects.toMatchObject({ code: "INVALID_INPUT", category: "input" });
      await pi.shutdownHandlers[0]?.();
    } finally {
      if (previousRunsDir === undefined) {
        delete process.env.PURE_AUTO_CODEQL_V2_RUNS_DIR;
      } else {
        process.env.PURE_AUTO_CODEQL_V2_RUNS_DIR = previousRunsDir;
      }
      if (previousCodeqlPath === undefined) {
        delete process.env.CODEQL_PATH;
      } else {
        process.env.CODEQL_PATH = previousCodeqlPath;
      }
      await rm(root, { recursive: true, force: true });
    }
  });
});
