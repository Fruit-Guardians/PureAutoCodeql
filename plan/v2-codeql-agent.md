# V2 CodeQL Agent 计划

- 状态：`in_progress`
- 最后更新：2026-08-24
- 当前阶段：M2.1 Python 验收可信化

## 一句话目标

用户提供漏洞描述或补丁以及 CodeQL 数据库，系统生成经过编译、执行、断流诊断和样本验证的可复用变体查询包。

## 已接受的设计原则

1. **Pi-first，但不 Pi-only**：首发提供 Pi Extension，核心能力保持可被 CLI、CI、SDK 和其他 Agent 复用。
2. 产品聚焦 CodeQL 查询合成与验证，不建设通用 CVE 分析平台。
3. 首要契约是“漏洞描述或补丁 + CodeQL 数据库 -> 可验证的变体查询包”。
4. 强壮性和解耦属于架构准入条件，不允许在完成业务功能后再补。
5. V2 在当前仓库的隔离 workspace 开发，与 V1 共用 Golden Cases；达标前不删除 V1。

## 待原型验证的技术方向

- 语言：TypeScript，严格类型模式。
- Pi 宿主：Extension 模式使用 Pi 提供的 Session、模型与 Agent Loop。
- 独立 Agent 内核：CLI 的无头 Agent 模式候选使用 `@earendil-works/pi-agent-core` 与 `@earendil-works/pi-ai`；普通确定性 CLI 不需要 Agent Loop。
- 执行原则：Pi 负责模型推理与工具选择，确定性 Workflow Controller 负责阶段、预算、状态转换和验收。

## 产品输入契约

### 主流程必需输入

1. 漏洞描述或补丁，至少提供一种。
2. 对应语言的可用 CodeQL 数据库。

### 可选增强输入

1. 源码工作区或仓库地址，用于读取完整上下文和补丁两侧代码。
2. 修复前与修复后两个 CodeQL 数据库，用于差分验证。
3. 已知正样本、负样本、Source/Sink 提示和预期路径。

### 数据库缺失时

Pi Extension 可以进入引导式建库流程：检测语言和构建系统、生成建库计划、展示将执行的命令，经策略检查和用户批准后调用独立 Core 创建并验证数据库。建库是主流程之前的 bootstrap，不进入查询生成的自主修复循环。

建库策略不能把语言能力写死：`codeql_doctor` 先记录本机 CodeQL CLI 版本，通过 `codeql resolve languages` 和当前 CLI 帮助信息确认可用 extractor、参数与 build mode，再生成版本匹配的执行计划。

## V2 范围

### 计划包含

1. 接收漏洞描述或补丁以及 CodeQL 数据库；可选接收源码目录和验证样本。
2. 提取安全不变量，并识别 Source、Sink、Barrier、Sanitizer 和缺失流模型。
3. 生成并维护 `exact`、`variant`、`exploratory` 三类查询。
4. 使用 CodeQL CLI/LSP 编译、执行和快速求值。
5. 空结果时执行正向/反向 Partial Flow，并基于证据修复模型。
6. 对漏洞版本、修复版本、正样本和负样本执行验证。
7. 输出 Query Pack、SARIF、证据、运行轨迹和 manifest。

### 第一阶段不包含

1. 通用安全聊天助手或通用 Coding Agent。
2. 完整 NVD/GHSA 情报平台。
3. 复杂项目管理后台和多租户 SaaS。
4. 未经验证的 Prompt 或 CodeQL 模型自动写回生产规则库。
5. V1 的逐文件、逐功能机械翻译。
6. 未经明确批准自动执行目标项目的任意构建脚本。

## 候选产品结构

```text
PureAutoCodeql/
├── pure_auto_codeql/                   # Python V1，迁移期保持可运行
├── v2/                                 # 隔离的 TypeScript workspace
│   ├── packages/
│   │   ├── contracts/                  # 版本化 Schema 与事件协议
│   │   ├── core/                       # Domain、Application、Ports、Controller
│   │   ├── codeql-runner/              # CodeQL CLI/LSP 与进程执行适配器
│   │   ├── pi-extension/               # Pi 命令、UI、Agent 工具适配
│   │   └── cli/                        # 不依赖 Pi 的本地入口
│   └── package.json
├── test/golden/                        # V1/V2 共用 Golden Cases
└── plan/                               # 共用计划和架构决策

Pi Coding Agent -> pi-extension -> core -> codeql-runner -> CodeQL CLI / LSP
V2 CLI -------------------------> core -> codeql-runner -> CodeQL CLI / LSP
```

- Pi Extension 只负责交互、上下文接入、命令注册和工具暴露，不承载核心业务状态。
- Extension 模式直接复用宿主 Pi 的模型、Session 和 Agent Loop，不在扩展内部再次创建 Agent；独立 CLI 的无头模式才考虑嵌入 `pi-agent-core`。
- Core 提供确定性、可测试的 CodeQL 操作，未来可被 CLI、API、CI 和其他 Agent 调用。
- Workflow Controller 位于 Core/Application 层，约束状态、预算、重试和验收；Pi 只是一个 Agent Loop 适配器。
- V2 暂不新建仓库；先在现有仓库内隔离开发并与 V1 共用 Golden Cases。达到准入门槛后，再依据发布节奏、权限边界和 V1 退役计划决定是否拆仓。

### 强制依赖方向

| Package | 允许的 V2 内部生产依赖 |
| --- | --- |
| `contracts` | 无 |
| `core` | `contracts` |
| `codeql-runner` | `contracts`、`core` |
| `pi-extension` | `contracts`、`core`、`codeql-runner`、Pi Extension API |
| `cli` | `contracts`、`core`、`codeql-runner` |

- `contracts` 不依赖 Pi、CodeQL 进程、UI、数据库或具体 LLM SDK。
- `core` 不导入任何 Pi 类型，不直接调用 shell、文件系统、网络或数据库；外部能力全部通过 Ports 注入。
- `codeql-runner` 实现 Core 定义的 CodeQL、Process、Filesystem 和 Artifact Ports。
- `pi-extension` 与 `cli` 只做参数转换、依赖装配和结果呈现，不复制工作流逻辑。
- 禁止反向依赖和循环依赖；通过静态依赖检查进入 CI。

建议的 Pi 命令：`/codeql-doctor`、`/codeql-init`、`/codeql-generate`、`/codeql-status`。

## Pi 中的使用形态

### 开发与安装

```bash
# 开发期临时加载
pi -e ./v2/packages/pi-extension

# 发布后安装为 Pi Package
pi install npm:@pure-auto-codeql/pi-extension@<version>
```

也可以将入口放在目标项目的 `.pi/extensions/`，只对可信项目自动加载。最终包通过 `package.json` 的 `pi.extensions` 声明扩展入口，Pi 相关包作为 `peerDependencies`，Core 作为扩展的运行时依赖。

### 典型用户流程

```text
用户在目标源码目录启动 pi
    -> /codeql-doctor
       检查 CodeQL、语言 extractor、磁盘与依赖
    -> /codeql-init（已有数据库时跳过）
       检测 -> 计划 -> 审批 -> 隔离建库 -> 验证
    -> /codeql-generate <漏洞描述/补丁> --database <db>
       建模 -> 生成 -> 编译 -> 执行 -> Partial Flow -> 验证
    -> /codeql-status
       查看阶段、证据、失败原因和产物路径
```

用户也可以直接用自然语言提出任务；Pi 通过扩展注册的工具调用同一套 Core。斜杠命令用于提供稳定、可发现的显式入口，自然语言用于补充上下文和交互式诊断。

### 状态与恢复边界

- Pi Session 保存对话上下文，不作为运行状态的唯一事实源。
- Core 将每次运行持久化到 `runs/<run-id>/manifest.json` 和 `trace.jsonl`。
- Pi 退出、模型切换或上下文压缩后，可以用 `/codeql-status <run-id>` 恢复。
- Extension 运行在用户权限下；危险建库操作必须经过已经接受的分级审批和隔离策略。

### 实际效果预期

- 安装后用户可直接用自然语言提交补丁、漏洞描述和数据库路径，不必学习内部工具名。
- Pi 中持续展示当前阶段、数据库、预算、最近诊断和是否等待审批；完整日志写入 artifact，不挤占模型上下文。
- 已有数据库时，建模、生成、编译、执行、Partial Flow 和样本验证可以连续自动运行。
- 数据库缺失、需要构建/联网、覆盖文件或写入正式规则库时暂停并请求批准。
- 失败必须返回可操作的类别：环境、数据库、QL 编译、库兼容、执行、空结果、断流、验证失败或策略拒绝。
- 用户可以取消、退出 Pi 后恢复，也可以使用同一 `run-id` 从 CLI/CI 继续执行。

结果明确标注验证等级：

| 等级 | 含义 |
| --- | --- |
| `generated` | 只生成 QL，尚未验证。 |
| `compiled` | CodeQL 编译通过。 |
| `reproduced` | 命中已知漏洞位置。 |
| `differential` | 漏洞版本命中、修复版本不命中。 |
| `variant_validated` | 通过额外正负样本验证。 |

低于 `reproduced` 的结果不得在产品中表述为“可验证变体查询”。

## 候选工作流

```text
VERIFY_DATABASE
    -> UNDERSTAND
    -> COLLECT_EVIDENCE
    -> MODEL_SOURCE_SINK
    -> GENERATE_QUERY
    -> COMPILE
       -> REPAIR_SYNTAX (on failure)
    -> RUN_QUERY
       -> PARTIAL_FLOW -> REPAIR_MODEL (on empty result)
    -> VALIDATE
    -> PACKAGE
```

每个阶段由 Workflow Controller 限制可用工具、重试次数、Token、执行时间和退出条件。Pi Agent 不直接决定系统级状态迁移。

## 计划中的 Core 内部操作

- `source_search`
- `source_read`
- `codeql_doctor`
- `codeql_detect_project`
- `codeql_plan_database`
- `codeql_create_database`
- `codeql_validate_database`
- `codeql_compile`
- `codeql_run`
- `codeql_quick_eval`
- `codeql_partial_flow_forward`
- `codeql_partial_flow_reverse`
- `codeql_lsp_diagnostics`
- `query_pack_create`
- `submit_final_query`

工具输入输出必须有版本化 TypeBox Schema；模型的文本回答不能替代工具产生的结构化事实。

社区调研后，Pi 第一版不直接暴露以上全部原子操作，而提供 `codeql_database`、`codeql_query`、`codeql_workflow` 三个聚合工具。实际模型稳定性测试若证明判别联合 Schema 过于复杂，最多拆为四个工具。

## 预期产物

```text
runs/<run-id>/
├── query-pack/
│   ├── qlpack.yml
│   ├── exact.ql
│   ├── variant.ql
│   └── exploratory.ql
├── models/
├── results/
│   ├── exact.sarif
│   └── variant.sarif
├── evidence.json
├── trace.jsonl
└── manifest.json
```

## 原型准入门槛

- QL 编译成功率不低于 90%。
- 已知漏洞命中率不低于 V1 基线。
- 能区分目标漏洞版本与修复版本。
- 空结果恢复成功率目标不低于 60%。
- 任一阶段失败后均保留可复现输入、诊断和产物。
- LLM 调用次数、Token、耗时和成本可观测，并能与 V1 对比。

准确率、误报率和成本的最终阈值将在 Golden Cases 基线完成后确定。

## 强壮性与解耦准入门槛

### 运行强壮性

- 所有长时间操作接收 `AbortSignal`，有明确 timeout，并能清理完整子进程树。
- 重试只用于已分类的瞬时故障；语法错误、模型错误和策略拒绝不得盲目重试。
- 状态和 artifact 采用临时文件加原子 rename 写入；进程崩溃后不得留下半写 manifest 冒充成功。
- 每个 run 具有幂等标识和互斥锁；重复 start/resume 不得同时执行同一阶段。
- 每阶段完成后写 checkpoint；Pi、CLI 或机器重启后从最后完成阶段恢复。
- stderr/stdout 有大小上限、ANSI 清理和敏感信息脱敏；完整原始日志也不得保存已识别的密钥。
- 路径必须经过规范化、workspace 边界和 symlink escape 检查；覆盖与递归删除默认禁止。
- 使用版本化错误码和 `retryable` 属性，UI 文本不是错误分类的事实源。

### 解耦验收

- `core` 的生产依赖树中不存在任何 `@earendil-works/pi-*` 包。
- 同一个 Golden Case 能通过 Pi Extension 和 CLI 调用同一 Application API，得到等价 manifest。
- fake CodeQL runner 可以替换真实 runner 完成 Controller 集成测试。
- 更换 Artifact Store、LLM provider 或 Pi 版本不要求修改 Domain 与状态机。
- Extension `index.ts` 只负责注册和装配，不允许出现 CodeQL 命令拼接或阶段业务逻辑。

### CI 质量门

1. 格式、lint、严格类型检查和依赖方向检查。
2. Domain/Schema/状态机单元测试与故障注入测试。
3. fake CodeQL 的 timeout、cancel、crash、partial write 和 retry 集成测试。
4. 真实 Pi RPC E2E：加载、命令、工具、审批、reload、退出与恢复。
5. 真实 CodeQL Golden Cases：编译、执行和差分结果。
6. `npm pack --dry-run`、临时安装 tarball、Pi smoke test 和运行依赖审计。

## M2：Python 查询生成闭环

- 状态：`in_progress`
- 目标：第一次证明“漏洞描述或补丁 + CodeQL 数据库 -> 经过编译、执行和差分验证的 Query Pack”主链路，而不是继续横向扩展工程基座。
- 首门语言：Python（D-015 已 accepted）。原因是无编译建库、已有 vulnerable/fixed Golden Case 和 reference-query truth baseline，适合以最少构建变量验证生成质量；JavaScript/TypeScript 留待后续第二门语言。

### M2 用户输入

- 必需：漏洞描述或补丁二选一、Python CodeQL vulnerable database。
- 可选：fixed database、源码目录、Source/Sink 提示、正负样本。
- 产品交互允许只有 vulnerable database；Golden 验收必须同时提供 vulnerable/fixed databases。

### M2 主流程

1. `workflow start` 规范化漏洞描述、补丁和数据库元数据，生成版本化 `VulnerabilitySpec`。
2. Pi 宿主 Agent 根据 Spec 产生版本化 `QueryCandidate`；Core 不直接依赖 Pi 或自然语言文本。
3. `codeql_query verify` 将候选写入隔离 run artifact，创建最小 qlpack，执行 compile 与 vulnerable database analyze。
4. 编译错误或空结果以结构化诊断返回 Pi；Pi 在明确预算内修订候选，不允许无限重试。
5. 有 fixed database 时执行差分验证：vulnerable 必须命中，fixed 必须满足零结果或显式上限。
6. 验证通过后 `finalize` 产出可复用 Query Pack、manifest、SARIF 摘要、验证证据和复现命令。

### M2 新契约

- `VulnerabilitySpec v1`：漏洞类别、描述/补丁摘要、Python 数据库、Source/Sink hints、创建时间、输入 provenance 和 `reference_query_excluded` 隔离声明。
- `QueryCandidate v1`：QL 文本、query id、候选轮次、生成来源、父候选和 spec id。
- `QueryDiagnostic v1`：compile/analyze/timeout/cancel/empty-result/fixed false positive/budget/differential-not-run 分类、位置、脱敏消息和 retryable。
- `QueryVerification v1`：compile、vulnerable/fixed 结果、flow 数量、rule/location 摘要、验证级别、CLI/extractor 信息、耗时和失败原因。
- `QueryPackManifest v1`：`query.ql`、`qlpack.yml`、spec、verification、evidence、`REPRODUCE.md` 和 `query-pack-manifest.json`，包含验证证据和复现命令参数数组。

### Pi、CLI 与 Core 边界

- Pi 继续使用宿主 Agent Loop 生成和修订候选，不在 Extension 内启动第二个 Agent。
- `codeql_query` 只暴露候选 `verify` 和结果读取等聚合动作；所有 CodeQL 执行在 Core/Application + runner adapter 中完成。
- `codeql_workflow` 暴露 `start | status | finalize`，只操作版本化契约和 run-id。
- CLI/CI 可以向同一 Application API 提交 QL 文件或 `QueryCandidate`，得到与 Pi 等价的验证结果。
- Query generation 属于 Agent 层；compile、run、差分判断、预算、状态、artifact 和最终验收属于确定性 Core。

### M2 Golden 验收

- 第一用例：`python_command_injection`。
- 生成 Agent 不得读取 reference `query.ql` 或 committed baseline 的候选内容；reference query 只作为 truth/oracle。
- 至少进行 5 次相互独立的生成运行，记录模型、参数、token、耗时、候选轮次和失败分类。
- 每次最多 3 个候选或修复轮次；超过预算必须确定性停止。
- 准入建议：至少 4/5 次在 vulnerable database 得到预期 Source-to-Sink flow，并在 fixed database 得到 0 结果。
- 每次成功都必须可由 CLI 在不调用模型的情况下，使用最终 Query Pack 和记录的参数重新验证。
- Pi RPC E2E 至少覆盖 start、候选 verify、一次结构化修订、finalize、退出后 status 恢复和工具错误。

### M2 明确不做

- 不支持第二门语言。
- 不实现自动 database bootstrap 或执行目标项目构建脚本。
- 不实现 Partial Flow、复杂断流定位和变体扩散。
- 不迁移或删除 V1。
- 不建设无头 API 服务；Core/Application API 保持可复用即可。
- 不以修改 Golden reference query 的方式让生成结果通过。

### M2 完成条件

- Python Golden 生成闭环达到准入建议或形成可解释的失败基线。
- Pi 与 CLI 复用同一验证 API，产出等价 `QueryVerification` 和 Query Pack manifest。
- timeout、cancel、完整子进程清理、输出限制、脱敏、checkpoint 和恢复继续通过回归。
- Golden evaluator 能检测 reference-query 泄漏、fixed 误报、空结果、超预算和不可复现产物。
- 真实结果与仅 fake/模拟验证明确分开记录。

本轮实现与验证记录（2026-08-24）：M2 Core/Application、Node CodeQL query adapter、Pi `codeql_query`/`codeql_workflow`、CLI candidate replay 和完整 Query Pack 已实现；`npm run check` 为 49 tests passed，`npm run test:m2-golden-fake` 为 8 tests passed，Pi RPC E2E 已覆盖 M2 start/verify/finalize、取消、reload、退出恢复和工具错误。使用隔离临时 Python vulnerable/fixed 数据库和 CodeQL CLI 2.26.1 的手工候选真实验证为 vulnerable 1 result/1 flow、fixed 0、differential passed，CLI replay 也通过。真实 LLM 五次 Golden 尚未执行：当前未配置 `PURE_AUTO_CODEQL_M2_GENERATOR`，`npm run test:m2-golden-real` 明确返回 `BLOCKED`，不计入 4/5。

### M2.1 下一轮：验收可信化

- 状态：`in_progress`
- 详细计划：[M2.1 验收可信化迭代计划](./m2-1-acceptance-hardening.md)。
- 范围：修复同一 run 并发丢状态、candidate id 错误复用、Source/Sink 未验真、reference query 未隔离、Query Pack 复现命令无效、Golden token/参数缺失和 workflow start 不可取消。
- 顺序：先完成状态一致性、语义证据、Golden 隔离、pack relocation replay 与 Pi 取消五个工程闸门，再执行 counted 真实模型五次 Golden。
- 约束：本轮不扩第二门语言；JavaScript/TypeScript 仍在 M2 完成后决策。

### M2.2 无模型依赖的新功能：Case Bootstrap

- 状态：`proposed`
- 详细计划：[M2.2 Case Bootstrap 新功能计划](./m2-2-case-bootstrap.md)。
- 目标：用户直接提供漏洞描述/补丁和源码目录；系统生成结构化 PreparedCase，已有数据库时检查绑定，缺失数据库时进入“检测—计划—审批—建库—验证”。
- 首版自动执行只支持 CodeQL CLI 明确声明的 `build-mode=none`，不运行目标项目构建脚本；autobuild/manual 只生成高风险计划。
- 工具边界：扩展现有 `codeql_database` 与 `codeql_workflow` action，不增加第四个公开工具，CLI 复用同一 Application API。
- 与 M2.1 的关系：无需 API/key，可在 M2.1 工程闸门期间实施；真实模型五次 counted Golden 仍等待获准凭据，Case Bootstrap 不能替代 4/5 门槛。

## 阶段计划

| 阶段 | 状态 | 交付物 |
| --- | --- | --- |
| 明确产品输入、输出和自主权边界 | `completed` | 产品边界与典型用户流程 |
| 确定 Pi 与 Workflow Controller 边界 | `completed` | Agent/Controller 接口与状态机 |
| 设计 TypeScript 模块与数据契约 | `completed` | 模块图、TypeBox Schema、事件协议 |
| 实现 M0 工程基座 | `completed` | 原子 owner-token 锁目录、失效接管、非所有者释放保护及多进程压力验收完成；本轮 POSIX/macOS 验证通过，Windows process-tree cleanup/CI 未纳入支持声明 |
| 建立 Golden Cases 与 V1 基线 | `completed` | 共享 manifest/schema、vulnerable/fixed 对照和 reference-query truth baseline 已通过真实 CodeQL 验收 |
| 实现最小 V2 原型 | `in_progress` | M2.1 加固并发一致性、Source/Sink 验真、Golden 隔离和 Query Pack 独立 replay；随后完成 Python 五次 counted Golden，JavaScript/TypeScript 留待后续第二门语言 |
| 实现 Case Bootstrap | `pending` | 漏洞描述/补丁 intake、PreparedCase、数据库检测/计划/审批、无构建建库、验证与 workflow handoff |
| 与 V1 对跑并作出迁移决策 | `pending` | 对比报告和 Go/No-Go 决策 |

## 主要风险

1. Pi 是 Agent Loop，不提供持久化工作流、沙箱和生产任务调度。
2. 全量重写可能丢失 V1 已积累的 CodeQL 修复逻辑、测试和语言知识。
3. TypeScript 改善工程一致性，但不会天然提高生成查询的准确率。
4. 如果只优化“生成”，而缺少双版本和正负样本验证，V2 不会形成真正壁垒。
5. Pi 项目与包名仍在快速演进，需要锁定版本并建立适配层，避免业务代码直接依赖不稳定 API。
6. `autobuild` 或手工构建可能执行不受信任脚本、访问网络并修改工作区，必须有审批、隔离和执行记录。

## 待深入讨论

1. M2 之后第二门支持语言是否选择 JavaScript/TypeScript？
2. 是否要求同时拥有漏洞版本和修复版本数据库？
3. Agent 可以修改哪些模型和查询文件，哪些写入必须人工批准？
4. 产品首先是 Pi Extension + 本地 CLI，还是同时提供无头 API 服务？
5. V2 是否保留路径筛选，还是只交付未经裁剪的 CodeQL/SARIF 结果？

## 变更记录

- 2026-08-23：建立 V2 候选计划，记录 TypeScript、Pi Agent Core、CodeQL 专注方向及原型门槛。
- 2026-08-23：确认主输入为“漏洞描述或补丁 + CodeQL 数据库”，主输出为可验证的变体查询包；增加 Pi Extension 引导式建库候选方案。
- 2026-08-23：接受分级建库权限模型；提出同仓库隔离 `v2/` workspace、达标后再评估拆仓的迁移策略。
- 2026-08-23：接受同仓库隔离 V2 的策略；补充 Pi Package 的加载、命令、自然语言调用与运行恢复设计。
- 2026-08-23：完成 Pi Extension 社区调研；提出三工具公开面、thin entry、Pi RPC E2E 与发布产物验证方案。
- 2026-08-23：正式接受“Pi-first，但不 Pi-only”；将强壮性、Ports/Adapters 解耦和分层质量门提升为架构准入条件。
- 2026-08-23：增加实施 Agent 启动提示词，将首轮范围限定为语言无关的 M0 工程基座。
- 2026-08-23：完成 M0 工程基座初版：采用严格 TypeScript npm workspace，落地版本化 contracts、Core 状态与 artifact 端口、安全只读 CodeQL runner、Pi Extension、CLI 及分层测试；未实现数据库创建、QL 生成或目标项目构建。
- 2026-08-23：复核发现正式数据库检查、崩溃恢复、取消持久化、错误 run-id、extractor 解析和真实 Pi RPC 覆盖仍未达到验收标准，M0 状态调整为 `in_progress`。
- 2026-08-23：完成 M0 验收修复：改用 `resolve database --format=json` 读取正式数据库元数据，支持死锁接管和稳定 manifest 回退，持久化 cancelled 并在错误中返回 run-id，修正 extractor/Pi 错误语义；真实 CodeQL 数据库与真实 Pi RPC E2E 验证通过。
- 2026-08-23：并发复核发现失效锁采用“检查后 unlink”存在 TOCTOU 竞争；100 轮、每轮 40 个竞争者的压力验证中有 20 轮出现多个持有者同时进入临界区，旧持有者释放时也可能删除新持有者的锁。M0 调回 `in_progress`，必须引入可验证所有权的原子接管与释放语义后才能完成。
- 2026-08-23：确认仓库已有 Java、Python、C/C++ 三个真实 CodeQL 正向 Golden fixture，`uv run pytest -m real_codeql -q` 为 3 passed；现有用例只验证“至少一个结果和一条路径”，尚缺修复版本、负样本、精确期望、统一 case manifest、可比较的 V1 基线与准入阈值。
- 2026-08-23：Gate A 通过：锁改为稳定目录加唯一 owner-token 文件，失效接管只竞争精确 owner entry 的原子 rename，并以非递归 `rmdir` 完成目录确认；100×24 同进程压力、24 个独立 Node 子进程竞争、V2 全套命令和隔离临时真实 CodeQL inspect 均通过。M0 标记为 `completed`，支持声明限定为 POSIX/macOS，进入 M1 Golden Cases 与 V1 基线。
- 2026-08-23：M1 建立共享 `test/golden/manifest.json` 与 `manifest.schema.json`（`golden.manifest/v1`/`golden.case/v1`），V2 contracts 可直接读取同一 JSON；保留三个 reference query，为 Java、Python、C/C++ 增加 `src_fixed` 对照，并固化 CWE、source/sink 位置、rule id、结果/flow 边界、构建模式、超时、平台、extractor 前置条件和 provenance。
- 2026-08-23：新增 `test.golden_baseline` reference-query-only runner 和 `test/golden/baseline.json`（`golden.baseline/v1`）。CodeQL 2.26.1 真实验证中，三个 case 的 vulnerable/fixed 数据库创建、query compile 和 analyze 均通过；每个 vulnerable 为 1 result/1 code flow，每个 fixed 为 0 result/0 code flow。报告将稳定语义与运行时间、平台、工具诊断分离，不包含数据库、SARIF、BQRS 或模型输出。
- 2026-08-23：Gate B 通过：`uv run pytest -m "not real_codeql and not real_llm" -q` 为 142 passed、2 skipped、4 deselected；`uv run pytest -m real_codeql -q` 为 3 passed；V2 `npm run check`、`npm run test:integration`、`npm run test:e2e` 和独立 `npm run test:lock` 均通过（全套 38、15、Pi RPC、11 lock tests）。M1 标记为 `completed`；未实现 LLM query generation、bootstrap、目标联网构建或 M2 首门语言原型，下一决策仍为选择 M2 首门语言。
- 2026-08-23：提出 M2 Python 单语言查询生成闭环：由 Pi 宿主 Agent 生成版本化候选，Core 确定性完成 compile、vulnerable/fixed 执行、预算、恢复和 Query Pack 验收；以 Python command-injection Golden Case 做至少 5 次隔离生成评测，候选准入为至少 4/5 次完成 vulnerable 命中且 fixed 为零结果。该范围和 Python-first 均保持 `proposed`，等待用户确认。
- 2026-08-23：接受 D-015，M2 Python 单语言查询生成闭环进入 `in_progress`；JavaScript/TypeScript 明确保留为后续第二门语言。生成新的 M2 实施 Agent 提示词，限定本轮只验证生成—编译—执行—差分—Query Pack 主链路，不扩展基础设施或实现 M2 之外能力。
- 2026-08-24：实现 M2 Python Query Workflow 最小闭环：版本化 VulnerabilitySpec/QueryCandidate/QueryDiagnostic/QueryVerification/QueryPackManifest，Core 确定性预算、取消、差分与 artifact，Node CodeQL compile/analyze/SARIF 适配器，Pi/CLI 共用 Application API；保留 `in_progress`，等待真实模型五次 Golden 与 4/5 门槛验收。
- 2026-08-24：代码验收发现当前 4/5 结论仍可能被并发状态覆盖、错误 Source/Sink、reference-query 暴露和不可执行的 pack replay 扭曲；新增 M2.1 验收可信化计划，要求先通过状态一致性、语义验真、Golden 隔离、独立 replay 和 Pi 取消闸门，再执行真实模型五次 Golden。
- 2026-08-24：启动 M2.1（`in_progress`）：引入独立 per-run workflow lease、候选 digest 幂等与唯一原子临时文件；SARIF 解析保留有界 flow evidence，Core 按 manifest Source/Sink 位置验真并报告 `QUERY_SEMANTIC_MISMATCH`；Query Pack 改为相对根路径并增加 integrity/replay 与 `query-pack verify`；Pi workflow start 传递 AbortSignal，Golden evaluator 改为 sanitized input、reference exact-copy 检测和完整模型/token metadata 协议。
- 2026-08-24：M2.1 C1-C5 自动闸门收尾：V2 `npm run check` 为 59 tests passed，integration 18、lock 11、Pi RPC E2E 通过；V1 非 real 为 142 passed、2 skipped、4 deselected，V1 real CodeQL 为 3 passed。真实 CodeQL 2.26.1 strict Source/Sink 与 relocated Query Pack replay 均为 differential passed（1 vulnerable result/flow、fixed 0）。C6 五次 counted Golden 仍因没有获准 generator/key 保持未执行，不改变 M2 `in_progress`。
- 2026-08-24：为真实项目验收补充外部 case/database/workspace-root 模式和 OpenAI-compatible wrapper；选用 `bmaltais/kohya_ss` 的修复前后真实 commit，使用 CodeQL 2.26.1 `--build-mode=none` 建立隔离数据库。内置宽泛 command-injection 查询在两版均产生 18 个结果，未作为通过；严格限定 `basic_caption_gui.py`、`images_dir` 参数和 `shell=True` 的候选在 vulnerable 得到 1 result/1 flow、fixed 为 0，外部 diagnostic evaluator 5/5 成功且 Query Pack replay 5/5 通过。所有 diagnostic 结果不计入 C6 的 4/5；真实 API wrapper 和凭据仍待用户配置。
- 2026-08-24：真实模型 API/key 等待用户后续提供；提出不依赖模型的 M2.2 Case Bootstrap，新增长文本/patch intake、PreparedCase 和数据库“检测—计划—审批—建库—验证”闭环，首版不执行 autobuild/manual 或任意项目构建命令。
