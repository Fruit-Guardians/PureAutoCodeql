# 架构决策记录

- 最后更新：2026-08-23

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
