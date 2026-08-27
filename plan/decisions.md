# 架构决策记录

- 最后更新：2026-08-26

状态含义：`proposed` 候选讨论；`accepted` 已达成共识；`rejected` 明确否决；`superseded` 已被后续决策替代。

| ID | 状态 | 决策 | 说明 |
| --- | --- | --- | --- |
| D-001 | `accepted` | V2 聚焦 CodeQL 查询合成与验证 | 产品价值是得到经过验证的 Query Pack，而非生成一段 QL 文本。 |
| D-002 | `proposed` | V2 采用 TypeScript | 统一 Agent、MCP/LSP、CLI、事件与 Schema 技术栈。 |
| D-003 | `proposed` | 采用 Pi Agent Core 作为 Agent Loop | 使用其多模型、工具调用和流式事件能力，但不把它当作持久化工作流引擎。 |
| D-004 | `proposed` | Pi 与确定性 Workflow Controller 分层 | Pi 负责推理和工具选择；Controller 负责状态、预算、重试、验收和恢复。 |
| D-005 | `proposed` | V2 与 Python V1 并行开发 | V2 达到 Golden Cases 准入门槛前不删除 V1。 |
| D-006 | `proposed` | 工具和产物采用版本化 Schema | Agent 文本不作为步骤间的权威数据契约。 |
| D-007 | `accepted` | 主输入为漏洞描述或补丁以及 CodeQL 数据库 | 源码、双版本数据库、样本与 Source/Sink 提示作为增强输入；主输出为可验证的变体查询包。 |
| D-008 | `accepted` | Pi-first，但不 Pi-only | 首发提供 Pi Extension；独立 Core 同时服务 CLI、CI、SDK 和其他 Agent，产品不被 Pi 生命周期或 API 锁定。 |
| D-009 | `accepted` | 数据库生成采用独立的引导式 bootstrap 与分级权限 | 只读检测自动执行；建库命令先展示并确认；涉及构建脚本或联网时强制隔离并单独确认，验证数据库后再进入查询生成。 |
| D-010 | `accepted` | V2 先在当前仓库的独立 `v2/` workspace 开发 | V1/V2 共用 Golden Cases、CodeQL 资源和计划，但依赖、构建与运行入口隔离；达到准入门槛后再评估拆分新仓库。 |
| D-011 | `proposed` | Pi Extension 模式复用宿主 Agent Loop | 扩展只注册 CodeQL 工具、命令、UI 和事件，不在 Pi 内部再次启动 Agent；仅独立 CLI 的无头模式考虑嵌入 `pi-agent-core`。 |
| D-012 | `proposed` | Pi 第一版暴露三个聚合 CodeQL 工具 | `codeql_database`、`codeql_query`、`codeql_workflow` 覆盖主流程；细粒度操作留在 Core，降低上下文成本和错误选工具概率。 |
| D-013 | `accepted` | 强壮性和解耦作为 V2 架构准入条件 | Core 采用 Ports/Adapters 且不依赖 Pi；长任务必须支持取消、超时、进程清理、原子状态、幂等恢复、错误分类和分层 E2E。 |
| D-015 | `accepted` | M2 首门语言采用 Python | 以无编译建库和现有 vulnerable/fixed Golden Case 降低变量，优先验证 Pi 生成、Core 编译执行、差分验收和 Query Pack 的完整闭环；JavaScript/TypeScript 作为后续第二门语言候选。 |
| D-016 | `accepted` | V2 原生集成 CodeQL QL Language Server，CLI 保持权威 | 无 VS Code 依赖的 headless TypeScript service；Core 只依赖协议无关 Language Service Port，session topology 由 D-017 单独决定。 |
| D-017 | `proposed` | LSP session topology 由兼容性矩阵决定 | 默认共享 session，但通过 SessionRouter 隐藏拓扑；若 C/C++/重型 pack 的 starvation 可复现，则采用确定性 pack-graph 分片，不随机按 timeout 扩进程。 |
| D-018 | `accepted` | 下一次大迭代只以 Pi 成功跑出真实 QL 链子为目标 | 输入项目、漏洞和数据库；Pi 完成 Source/Sink probe、QL draft/LSP 修复、CLI 验证和 Query Pack 交付。其他扩展能力延后。 |

## D-014：M0 使用 npm workspaces 与 Pi 兼容的 TypeBox 依赖

- 状态：`proposed`
- 日期：2026-08-23
- 背景：M0 需要在同一仓库隔离 contracts、core、CodeQL runner、Pi Extension 和 CLI，并兼容当前 Pi Package 的安装发布方式。
- 决策：使用 Node 22 + npm workspaces；contracts 使用与当前 Pi 0.84.2 运行时一致的 `typebox@1.3.7`；Pi Extension 以 `@earendil-works/pi-coding-agent` 作为 peer dependency，Core 不引入 Pi 包。
- 影响：单一 npm lockfile 和 workspace scripts 负责构建、类型检查、测试与 `npm pack --dry-run`；Pi API 版本仍需后续发布策略确认。
- 替代方案：pnpm、Yarn 或 Bun workspace；独立 `@sinclair/typebox` 版本；将 Pi 作为 Core 依赖。
- 验证方式：依赖方向脚本、严格 TypeScript 构建、真实 Pi RPC 加载/命令发现、CLI 集成测试和五个包的 pack dry-run。

## D-015：M2 首门语言采用 Python

- 状态：`accepted`
- 日期：2026-08-23
- 背景：M0/M1 已证明 V2 的分层工程基座、真实 CodeQL inspect、Golden manifest 和 V1 reference-query truth baseline 可用；M2 需要第一次验证产品核心的“生成—编译—执行—差分—Query Pack”闭环。
- 决策：M2 只实现 Python 单语言查询生成闭环，第一条 Golden 使用现有 `python_command_injection` vulnerable/fixed 数据库；至少运行 5 次相互独立的生成评测，每次最多 3 个候选/修订轮次，建议准入为至少 4/5 次通过 vulnerable Source-to-Sink flow 且 fixed 为 0 结果。JavaScript/TypeScript 作为后续第二门语言，不在 M2 实现。
- 影响：可优先验证 Pi 宿主 Agent Loop、结构化 `VulnerabilitySpec`/`QueryCandidate`、Core 确定性 CodeQL 验证、取消/预算/恢复和可复用 Query Pack；V1 保持并行，M2 不实现自动建库、目标项目构建、Partial Flow、复杂断流修复、变体扩散或无头 API。
- 验证方式：Pi 与 CLI 复用同一 Application API；Core 真实执行候选 QL 的 compile、vulnerable/fixed analyze 和差分判断；每次成功产物必须在不调用模型的情况下由 CLI 重放验证；真实 LLM Golden 评测与 fake/模拟测试分开记录，reference query 不得进入 Agent 输入。

## D-016：V2 原生集成 CodeQL QL Language Server

- 状态：`accepted`
- 日期：2026-08-24
- 背景：M3 已建立四语言 deterministic renderer、probe 和真实 differential，但真实模型修订仍依赖慢速 CLI compile 和不稳定 stderr；需要在昂贵候选验证前利用 Language Server 收敛 syntax/type/import/API resolution 错误。
- 决策：依据 GitHub 当前 CodeQL client 的 protocol/workspace 语义，在 V2 `codeql-runner` 实现无 VS Code runtime 依赖的 headless TypeScript Language Service；Core 通过版本化 `QlLanguageServicePort` 使用 diagnostics/definition/hover/completion。LSP draft revisions 与三次 CLI candidate budget 分离，CLI compile/analyze 始终是正式事实源，故障自动降级；session topology 由后续 D-017 隔离决定。
- 影响：Application 必须拥有可关闭资源的生命周期；需要稳定 scratch pack workspace、workspace folder/pack change 同步、URI/revision registry、capability negotiation、circuit breaker、输出限制和进程树清理。`codeql_query` 增加 `draft` action，但不增加 Pi 公共工具数量。
- 替代方案：每个候选只运行 CLI compile；为每门语言或每个 pack 启动独立 server；让 Pi 直接连接 LSP。它们分别造成反馈慢、资源和索引重复、宿主耦合，因此不采用。
- 验证方式：四语言 diagnostics/symbol intelligence conformance、单 server 四语言各 100 次无串线、pack graph 更新、kill/timeout/cancel/reload/exit 故障注入、CLI fallback、M3 20-case 回归，以及真实模型启用/禁用 LSP 的生成成功率 A/B。

## D-017：LSP session topology 由兼容性矩阵决定

- 状态：`proposed`
- 日期：2026-08-25
- 背景：L0 中单独 C/C++ workspace 能收到合法空 diagnostics；四 workspace 组合时 C/C++ 合法 URI 60 秒无通知。但该组合同时启用了 synchronous、预先标记全部 URI visible、一次性多 workspace 和逐 pack search path，尚不能归因。
- 候选决策：Core 只依赖 `QlLanguageServicePort`；adapter 内使用 `SessionRouter`。默认一个 shared session，只有受控矩阵证明某 pack graph/resource class 存在稳定 starvation 时才按确定性规则分片。
- 影响：contracts 和 Application API 不因拓扑变化；router 负责健康、容量、circuit breaker 与关闭全部 session。不得把单次 timeout 作为临时新建 session 的触发器。
- 验证方式：L0.1 单变量矩阵、四语言顺序轮换、dynamic workspace 的语义验证、pack graph 刷新、cold/warm latency 和 4×100 压力测试。
- 2026-08-25 实测补充：已完成 13-cell snapshot（13/13 clean shutdown）；async + active-only baseline、synchronous 对照、dynamic add、C++ first/cold、C++ last/warm 和三种 search-path 在当前 full run clean；all-visible 全量预标记未收到合法 diagnostics，qlpack watched update 的 8 秒 cell timeout、20 秒语义复跑成功。未达到可冻结 deterministic sharding 的重复性门槛，继续保持 shared default。
- 2026-08-26 复核补充：最新 snapshot 与独立 conformance 仍为 13/13 clean；dynamic add-one-by-one 与 qlpack watched update 均有真实 definition/diagnostics 语义结果。该证据支持保留 shared default，但尚不足以冻结 topology；重复统计、4×100 和故障注入仍待完成。
- 2026-08-26 实施补充：生产 `CodeqlLspDraftRunner` 已在单个 Application 内复用一个 shared stdio session，四个 stable scratch pack roots 通过 initialize 注册，draft 使用 URI/revision 隔离并在 close 时清理；shared-session 20-case real harness 通过。该结果证明 lifecycle 基座可用，但不替代 D-017 的重复统计、4×100 压力和故障注入，topology 仍保持 `proposed`。

## D-018：下一次大迭代只以 Pi 成功跑出真实 QL 链子为目标

- 状态：`accepted`
- 日期：2026-08-25
- 背景：V2 已有四语言 renderer、probe 和真实差分验证，但 Pi 还不能稳定从真实项目与漏洞输入独立跑出 QL Source→Sink 链子。
- 决策：M4 只实现“项目 + 漏洞 + CodeQL DB → Pi 生成 QL → LSP/CLI 修复验证 → 可重放 Query Pack”。
- 影响：优先修复三候选预算、strict endpoint 和诊断语义，接入隔离的生产 LSP draft loop，并完成 Pi 真实生成闭环。
- 延后：semantic variant、hard negative、自动建库、新语言、复杂 evidence/知识图谱、共享 LSP 拓扑优化和 TUI 重做。
- 验证方式：Python 与 JavaScript/TypeScript 真实项目各 5 次独立运行达到 4/5；Java/Kotlin、C/C++ 各至少一个真实端到端成功 case。完整门槛见 [M4 计划](./m4-evidence-driven-autonomous-query-synthesis.md)。
- 2026-08-26 实施补充：跨语言候选在 Core 中按 workflow Language Pack 做 admission，Pi guidance 要求在 workflow start 前填充 strict Source/Sink 位置；M4 real-model wrapper evaluator 已接入，但未配置真实模型 wrapper/API key，故 Gate D 尚未运行，M4 不标记完成。

## 新决策模板

```markdown
## D-XXX：标题

- 状态：proposed
- 日期：YYYY-MM-DD
- 背景：
- 决策：
- 影响：
- 替代方案：
- 验证方式：
```
