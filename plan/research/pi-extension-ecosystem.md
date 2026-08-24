# Pi Extension 社区调研

- 日期：2026-08-23
- 状态：`completed`
- 目的：评估成熟 Pi 扩展的产品形态、工程结构、运行状态、权限与发布方式，为 V2 设计提供依据。

## 样本与判断

### pi-mcp-adapter

- 用一个轻量代理工具按需发现大量 MCP 工具，避免把全部 Schema 常驻模型上下文。
- Server 默认 lazy connect，维护元数据缓存、失败退避、健康状态、重连和 session recovery。
- 提供引导式 setup，写配置前展示来源、优先级和变更；OAuth、工具调用和 UI 均有 consent 边界。
- Extension、CLI、公开 TypeScript API 共用实现；具备类型检查、单元/协议测试和发布产物检查。

对 V2 的启示：压缩模型可见工具面；CodeQL CLI 进程、版本发现、失败重试和状态快照均由 Core 管理。

### pi-subagents

- 用户安装后主要通过自然语言使用一个高层 `subagent` 工具，同时保留 doctor、guide、status 和控制命令。
- 前台/后台运行都有进度 UI、机器可读 artifacts、恢复和控制通道。
- 显式限制并发、递归深度、累计 spawn 数和能力上限；入口很薄，领域实现按 agents、runs、slash、tui、shared、api 分层。
- 单元、集成、E2E 分层测试，不要求真实模型完成主要 E2E。

对 V2 的启示：自然语言是主要入口，但需要确定性的 `/codeql-doctor`、`/codeql-status`；长任务必须可取消、可恢复、有预算上限。

### Piolium

- 与 V2 最接近的安全领域样本：Pi-native、多阶段、隔离上下文、限制并发、状态可恢复、输出证据目录。
- 通过 `/piolium-*` 命令提供 lite、balanced、deep、status、diff、confirm 等稳定入口，并保留 standalone launcher。
- 将阶段状态写入 `audit-state.json`，报告、发现、证据和临时 agent transcript 分目录保存。
- 当前版本仍为 `0.0.x`，公开仓库历史较短；适合作为架构参考，不能仅凭包下载量视为经过长期生产验证。

对 V2 的启示：采用阶段状态和证据目录；第一版不采用 17 阶段和多 Agent 编排，保持单 Agent + 确定性 Controller。

### pi-agent-modes

- 权限采用纵深防御：从模型工具列表移除能力、在 `tool_call` hook 再次阻断、同时注入模式约束。
- 项目配置仅在 project trust 后读取；状态以版本化 session entry 保存并在 resume/fork 后恢复。
- E2E 通过真实 Pi RPC 进程检查命令、持久化和工具阻断，并可选择真实模型验证。

对 V2 的启示：审批不能只依赖 Prompt；危险 CodeQL 建库操作要同时经过工具可见性、hook/policy 和 OS 隔离层。

### pi-codegraph

- 形态与 CodeQL 适配最接近：Pi 注册原生工具，内部启动本地分析 sidecar，通过结构化协议返回结果。
- 实现包含绝对路径校验、跨平台进程启动、超时、AbortSignal、子进程清理、stderr 脱敏和诊断长度限制。
- CI 包含类型检查、测试、外部 CLI 兼容检查和 `npm pack --dry-run`；使用 Changesets 与 npm provenance 发布。

对 V2 的启示：CodeQL runner 必须原生支持取消、超时、进程树清理、日志脱敏、跨平台路径和已测试的 CLI 版本范围。

## 社区成熟模式的共同点

1. 安装后即可通过自然语言开始，不要求用户先理解内部工具名。
2. 斜杠命令承担 setup、doctor、status、显式启动和恢复；LLM 工具承担任务中的结构化动作。
3. Pi 入口是适配层，领域状态与执行逻辑位于独立模块或外部引擎。
4. 长任务在磁盘持久化状态与 artifacts，不依赖对话上下文作为唯一事实源。
5. 对进程提供 timeout、cancel、cleanup、retry/backoff 和紧凑诊断。
6. 项目配置区分 global/project scope，项目本地配置受 trust 边界保护。
7. 模型可见工具数量受到控制，结果默认紧凑呈现，完整日志保存在 artifact 中。
8. 发布前验证真实 Pi 加载、包内容、peer dependency 与外部 CLI 兼容性。

## 对 V2 的具体调整建议

### Pi 公开工具面

Core 继续保留细粒度内部操作，但 Pi 第一版只暴露三个聚合工具：

1. `codeql_database`：`doctor | inspect | plan | create | validate`。
2. `codeql_query`：`compile | run | quick_eval | partial_flow`。
3. `codeql_workflow`：`start | status | resume | cancel | package`。

通过 TypeBox 判别联合 Schema 约束各 action 的参数。若模型对复杂联合 Schema 的稳定性不足，再拆成四个工具，而不是一开始暴露十多个工具。

### 用户命令

- `/codeql-doctor`
- `/codeql-init`
- `/codeql-generate`
- `/codeql-status`
- `/codeql-cancel`

命令和自然语言最终调用同一个 Application/Core API，不维护两套实现。

### Extension 代码结构

```text
packages/pi-extension/
├── index.ts                 # 只装配注册项
├── commands/
├── tools/
├── ui/
├── lifecycle/
└── package.json
```

复杂工作流、CodeQL 进程和运行状态不得进入 `index.ts`。

### 验证层次

1. Unit：Schema、命令解析、状态转换、审批策略、日志脱敏。
2. Integration：使用 fake CodeQL CLI 验证进程、超时、取消和错误分类。
3. Pi E2E：启动真实 Pi RPC、无真实 LLM，验证加载、命令、工具、reload 和恢复。
4. CodeQL Golden：使用真实 CodeQL CLI 和现有 Golden Cases 验证查询结果。
5. Package：`npm pack --dry-run`，临时安装发布 tarball，再启动 Pi 做 smoke test。

## 调研结论

V2 适合做成 Pi Package，其中 Extension 是主要交互入口，Core 是独立领域引擎。第一版应是“少量高层工具 + 稳定命令 + 磁盘状态 + 真实 CodeQL 验证”，不应是“大量原子工具 + 依赖 Prompt 自行维持阶段”的形式。

项目已经进一步接受“Pi-first，但不 Pi-only”原则，并把社区样本中反复出现的取消、超时、恢复、进程清理、配置 trust、测试分层和包验证固化为 V2 的强壮性门槛。
