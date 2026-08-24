import { resolve } from "node:path";

import {
  Application,
  RandomIdGenerator,
  SystemClock,
  type ApplicationApi,
} from "@pure-auto-codeql/core";

import { LocalArtifactStore } from "./artifact-store.js";
import { CodeqlRunner } from "./codeql-runner.js";
import { NodeFileSystemPort } from "./node-filesystem.js";
import { CodeqlQueryRunner } from "./query-runner.js";

export interface LocalApplicationOptions {
  readonly cwd?: string;
  readonly runsDir?: string;
  readonly workspaceRoot?: string;
  readonly codeqlPath?: string;
  readonly timeoutMs?: number;
}

export function createLocalApplication(options: LocalApplicationOptions = {}): ApplicationApi {
  const cwd = resolve(options.cwd ?? process.cwd());
  const filesystem = new NodeFileSystemPort();
  const runsDir = resolve(options.runsDir ?? `${cwd}/runs`);
  const codeql = options.codeqlPath === undefined
    ? new CodeqlRunner({ cwd, workspaceRoot: options.workspaceRoot ?? cwd })
    : new CodeqlRunner({ cwd, workspaceRoot: options.workspaceRoot ?? cwd, executable: options.codeqlPath });
  const queries = options.codeqlPath === undefined
    ? new CodeqlQueryRunner({ filesystem })
    : new CodeqlQueryRunner({ filesystem, executable: options.codeqlPath });
  const dependencies = {
    codeql,
    queries,
    artifacts: new LocalArtifactStore(runsDir, filesystem),
    clock: new SystemClock(),
    ids: new RandomIdGenerator(),
  };
  if (options.timeoutMs === undefined) {
    return new Application(dependencies);
  }
  return new Application({
    ...dependencies,
    defaultTimeoutMs: options.timeoutMs,
  });
}
