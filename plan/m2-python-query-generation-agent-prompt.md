# PureAutoCodeQL V2 M2 实施 Agent 启动提示词

你负责在现有 PureAutoCodeQL V2 M0/M1 基座上完成 M2：Python 单语言的 CodeQL 查询生成闭环。工作目录是仓库根目录 `/Users/zhangboxiang/Progarm/PureAutoCodeql`。

本轮第一次验证产品核心价值：

```text
漏洞描述/补丁 + Python CodeQL 数据库
    -> VulnerabilitySpec
    -> Pi 宿主 Agent 生成 QueryCandidate
    -> Core compile/analyze/结构化诊断
    -> Pi 在预算内修订候选
    -> vulnerable/fixed 差分验证
    -> 可复用 Query Pack
```

不要把本轮变成继续扩展基础设施的任务。必须先跑通一条真实 Python Golden 闭环，再补足必要的通用契约和测试。

## 开始前必须完整阅读

按顺序阅读：

1. `AGENTS.md`
2. `plan/README.md`
3. `plan/v2-codeql-agent.md`
4. `plan/decisions.md`
5. `plan/implementation-agent-prompt.md`
6. `v2/README.md`
7. `test/golden/README.md`
8. `test/golden/manifest.json`
9. `v2/packages/core/src/ports.ts`、`v2/packages/core/src/application.ts`、`v2/packages/core/src/workflow-controller.ts`
10. `v2/packages/pi-extension/src/index.ts`、`v2/packages/cli/src/cli.ts`

先检查 `git status --short --untracked-files=all`、V2 测试配置和当前 CodeQL CLI。仓库可能包含用户尚未提交的 untracked 文件；保留这些文件，不 reset、不 checkout、不删除、不顺手整理无关内容。

## 已接受的边界

- D-015 已接受：M2 首门语言是 Python；JavaScript/TypeScript 是后续第二门语言，不在本轮实现。
- Pi-first，但不 Pi-only。Pi Extension 是生成入口，Core/Application API 必须同时被 CLI/CI 调用。
- Core 不依赖 Pi，不读取 Pi 类型，不启动 Agent，不持有 LLM SDK。
- Pi Extension 复用宿主 Pi 的 Session、模型和 Agent Loop；Extension 内禁止 `new Agent`、独立模型循环或第二套对话状态机。
- Core 确定性负责 schema 校验、run-id、状态迁移、轮次预算、timeout、取消、子进程树清理、artifact、checkpoint、恢复、compile/analyze、差分判断和最终验收。
- V1/V2 并行。不得删除、替换或大规模修改 Python V1。
- 所有外部输入、候选、诊断、验证结果和 Query Pack manifest 使用版本化 Schema；模型文本不是步骤间的事实源。
- 保留 M0 已验收的平台声明：当前 POSIX/macOS 路径已验证；不得声称 Windows process-tree cleanup/CI 已完成。

## 本轮明确不做

- 不实现第二门语言。
- 不实现自动 database bootstrap、autobuild、目标项目构建脚本或联网依赖安装。
- 不实现 Partial Flow、复杂断流修复、variant expansion、大规模样本扩散。
- 不实现无头 API 服务。
- 不迁移、删除或替换 V1。
- 不修改 `test/golden/*/query.ql` 让候选通过。
- 不把 reference query、reference baseline 中的候选文本或模型原始输出泄漏给生成 Agent。
- 不把真实 LLM key 写入代码、fixture、日志、artifact 或提交文件。

## 目标 Golden 与输入隔离

第一条真实 Golden 是 `python_command_injection`：

- vulnerable/fixed 数据库都必须存在；普通产品流程可以只提供 vulnerable database，但 Golden gate 不允许省略 fixed database。
- 生成 Agent 可接收漏洞描述或补丁摘要、语言、数据库元数据以及用户明确提供的 Source/Sink hint。
- 生成 Agent 不得读取 `test/golden/python_command_injection/query.ql`、reference query 内容、baseline 中任何候选内容或用于 oracle 的内部实现。
- Golden evaluator 可以在 Agent 之外读取 reference query/manifest expected 作为真值判定，但不得把它们放入 Pi prompt、VulnerabilitySpec 的隐藏字段、tool details、candidate context 或修订诊断。
- 测试必须能证明 reference query 内容没有出现在 Agent 输入和 QueryCandidate 生成上下文中；不要只靠代码审查说明。
- vulnerable 必须出现预期 Source-to-Sink flow；fixed 必须为 0 结果。结果边界、rule id、位置和 code flow 语义沿用共享 Golden manifest。

普通单数据库输入仍应支持：没有 fixed database 时可完成 compile/vulnerable analyze，并把差分验证标记为未执行，不得伪造 `differential` 成功。

## 必须交付的契约

在 `v2/packages/contracts` 增加严格 TypeBox schema、静态类型、导出和错误输入测试。建议保持 snake_case，与现有 Golden manifest 的 JSON 风格一致；具体字段可扩展，但不能删除以下事实：

### `VulnerabilitySpec v1`

至少包括：

- `schema_version`、`spec_id`、`language`，M2 只接受 `python`；
- 漏洞描述或补丁摘要，明确 provenance 和是否由用户提供；
- vulnerable database 必填，fixed database 可选；路径经过现有 workspace/canonicalization 安全检查；
- 可选 Source/Sink hints；
- 输入来源、创建时间和不包含 reference query 的隔离声明；
- 生成约束：候选轮次上限、超时、是否要求 code flow、fixed 差分策略。

### `QueryCandidate v1`

至少包括：

- `candidate_id`、`query_id`、`ql_text`、`language`；
- generation/revision `round`，最大 3；
- `origin`（Pi generated、CLI submitted、revision 等）和可选 `parent_candidate_id`；
- 生成所用 `spec_id`；
- 不把模型 secret、完整 prompt 或 reference query 内容写入 candidate。

### `QueryDiagnostic v1`

至少区分：

- `compile_failed`；
- `analysis_failed`/`process_timeout`/`process_cancelled`/`process_crashed`；
- `empty_result`；
- `vulnerable_expectation_failed`；
- `fixed_false_positive`；
- `differential_not_run`；
- `budget_exceeded`；
- `invalid_candidate`。

诊断必须包含稳定分类、retryable、候选/run 标识、可选 QL location、脱敏后的 stdout/stderr 摘要和下一步建议。不得把 UI 文本作为分类事实源，也不得无限重试。

### `QueryVerification v1`

至少包括：

- candidate/spec/run 标识和 schema version；
- compile 状态、vulnerable analyze 状态、fixed analyze 状态或 `not_run`；
- vulnerable/fixed result count、code-flow count、rule id/location 语义匹配；
- `verification_level`，明确区分 generated、compiled、reproduced、differential；
- `passed`、失败分类、QueryDiagnostic 列表；
- CodeQL CLI/extractor 信息、耗时、超时和取消结果；
- 结果 artifact 的相对路径，不写工作区外的临时绝对路径。

### `QueryPackManifest v1`

最终 manifest 至少包括：

- pack/schema/version、query id、language、CWE/漏洞类别和 provenance；
- `qlpack.yml`、最终 `query.ql`、verification/evidence 文件的相对路径；
- QueryCandidate、VulnerabilitySpec 和 run-id；
- CodeQL CLI/extractor 版本、query pack dependencies；
- vulnerable/fixed 数据库的 canonical path 或稳定指纹（不复制数据库）；
- 最终验证结果和 source/sink/code-flow 证据摘要；
- 不调用模型即可重放的参数数组命令；
- 生成与验证时间、失败/成功状态、artifact schema version。

## Core/Application 实现要求

扩展现有 Ports/Adapters，不把 CodeQL 命令拼接到 Pi Extension。至少增加可测试的 Query/Workflow application API 和相应 Port：

1. `codeql_query` 的确定性 `verify`：接收已结构化的 `QueryCandidate` 和 `run-id/spec`，在隔离 artifact 下创建最小 qlpack，使用参数数组执行 query compile 和 database analyze；不能执行目标项目构建。
2. 对 vulnerable database 必须执行结果边界、rule/location、Source-to-Sink code flow 验证；有 fixed database 时必须执行 fixed analyze 和差分判断。
3. timeout、AbortSignal、输出上限、进程树清理、ANSI/secret 脱敏和错误分类复用 M0 适配器语义。
4. 单次候选验证失败只能产生结构化诊断。修订轮次由 Controller 计数，最大 3；超过预算确定性返回 `budget_exceeded`，不能由 Pi 自行绕过。
5. `codeql_workflow` 提供 `start | status | finalize`：
   - `start` 创建 run、保存 VulnerabilitySpec 和约束，不能声称已生成候选；
   - `status` 只读取持久化状态、候选摘要、诊断、checkpoint 和 artifact；
   - `finalize` 只能在验证通过后生成完整 Query Pack，失败时保留可复现 artifact，不得强制打包失败候选为成功。
6. 每个候选/轮次写 checkpoint；Pi 退出、取消、进程崩溃后可通过 run-id 恢复，不重复执行已完成的验证阶段。
7. fixed database 缺失时，`QueryVerification` 必须明确 `differential_not_run`；只有完成 vulnerable/fixed 对照才能得到 `differential`。

## Pi Extension 要求

- 注册 `codeql_query` 和 `codeql_workflow` 两个聚合工具；工具参数先用 contracts schema 校验。
- `codeql_query` 至少支持候选 verify 和结构化结果读取；`codeql_workflow` 只支持 `start | status | finalize`。
- Pi 工具捕获异常时必须抛出 `DomainError`，让 Pi 产生 `isError=true`；不得把失败包装成普通成功结果。
- Pi 生成/修订候选时只使用宿主 Agent Loop 的上下文和模型；工具负责把 `QueryDiagnostic` 返回给宿主 Agent，不直接调用模型。
- 不在 Extension 中复制轮次预算、差分判断、状态机或 Query Pack 文件写入逻辑。
- 增加真实 Pi RPC E2E：start、一次候选 verify、一次基于结构化诊断的修订、finalize、退出后 status 恢复、取消和工具错误。

## CLI 要求

CLI 必须调用同一 Application API，而不是复制验证逻辑。至少支持等价于以下能力的显式入口（具体 flag 命名可按现有 CLI 风格调整）：

```text
workflow start --description/--patch --database <vulnerable-db> [--fixed-database <fixed-db>]
query verify --run-id <run-id> --query <query.ql>
workflow status <run-id>
workflow finalize <run-id> --output <query-pack-dir>
```

CLI 提交的同一个最终 `QueryCandidate`/Query Pack 必须在不调用模型的情况下得到与 Pi 相同的 `QueryVerification`；复现命令必须使用参数数组，不使用 shell 拼接。

## Query Pack 交付结构

成功的最终 artifact 至少包含：

```text
runs/<run-id>/query-pack/
├── qlpack.yml
├── query.ql
├── query-pack-manifest.json
├── verification.json
├── evidence.json
└── REPRODUCE.md
```

不得只输出 `query.ql`。`REPRODUCE.md` 中的命令必须与 manifest 的参数数组一致，并且 CLI 重放不需要模型、不读取 reference query、不访问临时数据库之外的隐藏文件。

## 测试与 Gate M2

先增加 fake 单测和确定性集成测试，再执行真实 Golden。普通 `npm test`、`npm run check` 和 V1 普通 pytest 不得需要 LLM key；真实模型评测必须是明确 opt-in 的独立命令，并将真实结果与 fake/模拟结果分开保存。

必须覆盖：

- contracts 合法/非法输入、版本和不允许字段；
- QL compile 成功/语法失败、analyze 失败、空结果、错误 rule/location、缺失 code flow、fixed false positive；
- timeout、cancel、crash、输出截断、脱敏、轮次上限、重复 verify 幂等、checkpoint/resume；
- 只有 vulnerable database 时的 `differential_not_run`；
- Query Pack 完整性、manifest 路径安全、CLI 无模型重放；
- reference query 不进入 Agent 输入的泄漏检测；
- Pi RPC 的 start/verify/revise/finalize/status-after-exit/error；
- V1 全套回归。

真实 Python Golden evaluator 必须：

1. 使用 `python_command_injection` 的 vulnerable/fixed 数据库；数据库可由测试前置步骤在临时目录创建，但产品本身不得新增 bootstrap。
2. 进行至少 5 次相互独立的生成运行；每次最多 3 个候选/修订轮次。
3. 记录模型/provider、模型参数、token、耗时、candidate round、诊断分类、最终验证结果和是否 CLI 重放成功；不记录 secret 或完整模型原始输出到仓库。
4. 建议准入：至少 4/5 次同时满足 vulnerable 预期 Source-to-Sink flow、fixed 结果为 0、finalize 成功、CLI 无模型重放成功。
5. 若当前环境没有真实 LLM key，必须明确报告“真实 Golden 未执行/被阻塞”，不得用 fake 结果冒充 4/5。

Gate 命令至少包括：

```bash
cd v2
npm run check
npm run test:integration
npm run test:e2e
npm run test:m2-golden-fake
npm run test:m2-golden-real   # 明确 opt-in；没有 key 时不伪造通过

cd ..
uv run pytest -m "not real_codeql and not real_llm" -q
uv run pytest -m real_codeql -q
```

同时执行 `git diff --check`，并检查未跟踪文本文件的 trailing whitespace。临时数据库、SARIF、BQRS、`node_modules`、模型原始输出和 secret 不得提交。

## 停止条件与最终报告

遇到以下情况停止扩大范围并报告：

- 需要修改 accepted 决策；
- 需要实现第二语言、bootstrap、目标项目构建、Partial Flow 或 API 服务；
- Pi API 无法在宿主 Agent Loop 内完成而需要在 Extension 内启动新 Agent；
- 真实 Golden 需要用户提供尚未授权的新凭据或外部权限；
- 真实 LLM 评测无法执行。

最终报告必须分开列出：

- 已实现的契约、Core、Pi、CLI、artifact 和测试；
- 真实 CodeQL/真实 Pi/真实 LLM 验证结果；
- fake/模拟验证结果；
- 跳过项和阻塞原因；
- 4/5 准入统计及每次失败分类；
- Query Pack CLI 重放证据；
- 残余风险和下一项用户决策（第二门语言）。

完成实现后才可将主计划的“实现最小 V2 原型”改为 `completed`；如果真实 Golden 尚未执行，不得宣称 M2 完成。
