# V2 实施 Agent 启动提示词

复制下面内容，作为实施 Agent 的首条任务指令。

---

你负责启动 PureAutoCodeQL V2 的实施。工作目录是仓库根目录。当前任务不是一次性重写整个项目，而是完成 V2 的 M0 工程基座，证明架构边界、Pi/CLI 双入口和运行强壮性可以成立。

## 开始前必须完成

按顺序完整阅读：

1. `AGENTS.md`
2. `plan/README.md`
3. `plan/v2-codeql-agent.md`
4. `plan/decisions.md`
5. `plan/research/pi-extension-ecosystem.md`

检查当前 `git status`、现有目录和测试配置。仓库可能存在用户尚未提交的修改，这些修改不属于你，不得覆盖、回退或顺手整理。计划目录是项目决策的事实源；遇到本提示词与计划冲突时，以已标记为 `accepted` 的架构决策为准，并报告冲突。

先给出一份简短实施计划和预计新增的文件树，然后直接开始工作。除非遇到下方列出的停止条件，不要把可以从仓库、工具或计划中确定的问题退回给用户。

## 不可违反的边界

- Pi-first，但不 Pi-only。首发是 Pi Extension，Core 必须同时支持 CLI、CI、SDK 和其他 Agent。
- V2 放在当前仓库的独立 `v2/` workspace；不得新建仓库，不得删除、搬迁或大规模修改 Python V1。
- TypeScript 使用严格类型模式。M0 不得使用 `any` 绕过领域契约；确需处理不可信输入时使用 `unknown` 并显式校验。
- `contracts` 不依赖其他 V2 包。
- `core` 只依赖 `contracts`；不得导入任何 `@earendil-works/pi-*` 包，不得直接调用 shell、文件系统、网络、数据库或具体 LLM SDK。
- 外部能力由 Core 定义 Ports，由适配器实现并通过构造参数装配。禁止 service locator、隐式全局单例和循环依赖。
- `pi-extension` 与 `cli` 只负责参数转换、依赖装配和结果呈现，不得复制状态机、CodeQL 命令拼接或验证逻辑。
- Pi Extension 复用宿主 Pi 的 Session、模型和 Agent Loop，不得在扩展内部再启动一套 Agent。
- 现阶段不得引入多 Agent、Web API、队列、Redis、Postgres 或 SaaS 管理界面。
- 不得执行目标项目构建脚本，不得联网安装目标项目依赖，不得覆盖已有 CodeQL 数据库。
- 不得把模型文本当作步骤间事实；状态、错误、工具输入输出和产物全部使用版本化 Schema。

## M0 交付范围

### 1. Workspace 与包边界

在 `v2/` 建立最小 TypeScript workspace。至少包含：

```text
v2/
├── packages/
│   ├── contracts/
│   ├── core/
│   ├── codeql-runner/
│   ├── pi-extension/
│   └── cli/
├── package.json
├── tsconfig.base.json
└── README.md
```

先检查 Pi 当前运行时和仓库已有 Node 工具，再选择 workspace/package manager。优先减少工具链种类并兼容 Pi Package 的安装发布方式。把选择及原因写入 `plan/decisions.md`，初始状态为 `proposed`；这项选择不应阻塞 M0。

为包依赖增加自动检查。测试必须能证明 `core` 没有 Pi 依赖，且不存在禁止的反向依赖。

### 2. Contracts

建立版本化 TypeBox Schema 和对应静态类型，至少覆盖：

- `RunId`
- `RunStatus` 与合法阶段
- `VerificationLevel`
- `CodeqlEnvironment`
- `DatabaseManifest`
- `CodeqlDiagnostic`
- `RunManifest`
- 版本化领域错误，包含稳定 `code`、`category`、`retryable` 和结构化 `details`

所有外部输入在边界解析。Schema 版本必须进入 manifest；不要为尚未实现的完整业务提前设计大量字段。

### 3. Core

定义最小 Ports：

- `CodeqlPort`
- `ProcessPort`
- `FileSystemPort`
- `ArtifactStorePort`
- `ClockPort`
- `IdGeneratorPort`

实现：

- `DoctorService`
- `RunStatusService`
- 最小 Workflow Controller 和合法状态转换
- run 创建、checkpoint、完成、失败、取消和恢复语义

Controller 不得依赖 Pi Session。重复执行 `start`/`resume` 必须有幂等行为；失败状态不得伪装成成功。

### 4. CodeQL Runner

实现语言无关、只读的 M0 能力：

- 探测 CodeQL CLI 路径和版本
- 执行 `codeql resolve languages`
- 检查给定数据库路径并产出结构化 `DatabaseManifest`
- 把进程退出、超时、取消、无 CLI、无 extractor、无效数据库分别映射为稳定错误码

进程执行必须：

- 使用参数数组且默认 `shell: false`
- 接收 `AbortSignal`
- 设置 timeout
- 清理子进程树
- 限制 stdout/stderr 大小
- 去除 ANSI 并脱敏 token、secret、password、API key、Bearer 等常见凭据
- 不把未经校验的路径或模型文本拼接为 shell 命令

M0 不实现 `database create`，只实现 doctor、inspect 和 validate 所需的安全只读能力。

### 5. Pi Extension 与 CLI

Pi Extension 至少提供：

- `/codeql-doctor`
- `/codeql-status [run-id]`
- 一个只读 `codeql_database` 工具，M0 仅开放 `doctor | inspect | validate`

CLI 至少提供等价的：

```text
pure-auto-codeql-v2 doctor [--json]
pure-auto-codeql-v2 database inspect <path> [--json]
pure-auto-codeql-v2 status <run-id> [--json]
```

Pi 和 CLI 必须调用同一 Application API，并对相同输入生成等价的结构化结果。Extension 入口保持薄，只注册命令、工具、UI 和 lifecycle cleanup。

不要自动修改用户的 `~/.pi` 配置，也不要在实现过程中全局安装扩展。提供本地开发加载与临时安装说明即可。

### 6. 状态与 Artifact

M0 使用本地文件实现 ArtifactStore，默认写入 `runs/<run-id>/`。要求：

- 临时文件加原子 rename
- manifest 版本校验
- run 互斥锁
- 崩溃或半写文件检测
- checkpoint 后可恢复
- status 不依赖 Pi 对话记录

任何测试不得把 artifact 写进真实用户目录；使用隔离临时目录。

## 测试与验证

至少完成以下验证：

1. Schema、错误分类和状态转换单元测试。
2. fake Process/CodeQL adapter 的成功、超时、取消、崩溃、输出截断、敏感信息脱敏和重试分类测试。
3. Artifact 原子写入、锁、损坏 manifest 和恢复测试。
4. 依赖方向测试。
5. CLI 集成测试。
6. Pi Extension 加载、命令注册和工具调用测试；能运行真实 Pi RPC E2E 时执行，否则提供可复现的阻塞证据和最接近的自动化替代测试。
7. 本机存在 CodeQL CLI 时运行真实 doctor/inspect smoke；不存在时测试必须明确 skip，不得伪造通过。
8. 发布包内容检查和 `npm pack --dry-run`。
9. 运行现有 Python 测试，确认 V1 没有回归。
10. `git diff --check`。

把实际可执行命令收敛到根级或 `v2/` 的统一脚本，例如 `typecheck`、`lint`、`test`、`test:integration`、`test:e2e`、`pack:check`。不要在最终报告中只写“应该通过”，必须给出真实执行结果；跳过项要写明原因。

## 本轮明确不做

- 不选择或实现第一门 CodeQL 查询语言。
- 不实现漏洞/补丁的 LLM 建模。
- 不实现 QL 生成、编译修复、Partial Flow 或差分验证。
- 不实现数据库创建和项目构建。
- 不迁移 V1 的 Agent、API、队列或数据库代码。
- 不发布 npm 包，不创建 Git tag，不提交或推送代码，除非用户另行授权。

## 停止并请求用户决策的情况

- 需要改变任何 `accepted` 决策。
- M0 必须修改 Python V1 才能继续。
- 需要执行构建脚本、联网下载目标项目依赖、覆盖或删除已有数据库。
- 需要提前选择 Java、Python 或 C/C++ 作为首门语言。
- 发现当前 Pi API 无法支持计划中的 Extension 形态，且没有保持 Core 独立的兼容方案。
- 工作区已有用户修改与 M0 文件直接冲突，无法安全绕开。

遇到普通实现困难、测试失败或工具缺失时，先做安全范围内的诊断和替代验证，不要立即停下。

## 完成标准与交付

只有同时满足以下条件，才能宣布 M0 完成：

- 包边界和依赖方向测试通过。
- Core 可以在没有 Pi 的测试进程中独立运行。
- Pi Extension 与 CLI 复用同一 Doctor/Status 服务。
- timeout、cancel、进程清理、原子状态和错误分类有自动化测试。
- 真实执行结果与跳过项完整记录。
- `plan/v2-codeql-agent.md` 的阶段进度、变更记录和新产生的决策已同步更新。

最终报告只写：完成内容、关键文件、验证结果、仍存在的风险、未决决策和下一里程碑建议。不要把尚未验证的能力描述成已经实现。

---
