# V2 CodeQL Agent 计划

- 状态：`in_progress`
- 最后更新：2026-08-25
- 当前产品主线：让 Pi 接收真实项目、漏洞和 CodeQL 数据库后，稳定跑出验证通过的 QL Source→Sink 链子

## 一句话目标

用户提供项目、漏洞描述或补丁以及 CodeQL 数据库，Pi 生成经过真实编译和执行验证的 QL Source→Sink 链子，并交付可重放 Query Pack。

## 已接受的设计原则

1. **Pi-first，但不 Pi-only**：首发提供 Pi Extension，核心能力保持可被 CLI、CI、SDK 和其他 Agent 复用。
2. 产品聚焦 CodeQL 查询合成与验证，不建设通用 CVE 分析平台。
3. 首要契约是“漏洞描述或补丁 + CodeQL 数据库 -> 可验证的变体查询包”。
4. 强壮性和解耦属于架构准入条件，不允许在完成业务功能后再补。
5. V2 在当前仓库的隔离 workspace 开发，与 V1 共用 Golden Cases；达标前不删除 V1。
6. 路线图以真实 QL 的 compile、漏洞命中、修复版差分和独立 replay 为进度，不以新增接口、语言枚举或 fake 测试数量代替生成能力。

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

本轮实现与验证记录（2026-08-24）：M2 Core/Application、Node CodeQL query adapter、Pi `codeql_query`/`codeql_workflow`、CLI candidate replay 和完整 Query Pack 已实现；当前 `npm run check` 为 14 个测试文件、65 tests passed，Pi RPC E2E 已覆盖结构化 draft 工具调用、取消、reload、退出恢复和工具错误。使用隔离临时 Python vulnerable/fixed 数据库和 CodeQL CLI 2.26.1 的真实候选验证为 vulnerable 1 result/1 flow、fixed 0、differential passed，CLI replay 也通过。真实 LLM 五次 Golden 尚未执行：当前未配置 `PURE_AUTO_CODEQL_M2_GENERATOR`，`npm run test:m2-golden-real` 明确返回 `BLOCKED`，不计入 4/5。

### M2.1 下一轮：验收可信化

- 状态：`in_progress`
- 详细计划：[M2.1 验收可信化迭代计划](./m2-1-acceptance-hardening.md)。
- 当前收口：[M2.1 R8 Case Admission 与验收语义](./m2-1-r8-admission-hardening.md)。R1-R7 主体已实现，但 case identity、第三次失败响应、strict path 和 metadata/compile 诊断未通过对抗验收。
- 范围：修复同一 run 并发丢状态、candidate id 错误复用、Source/Sink 未验真、reference query 未隔离、Query Pack 复现命令无效、Golden token/参数缺失和 workflow start 不可取消；并补齐 Pi native 失败暴露的 case 级预算、结构化 Python draft、metadata preflight、阶段化 Repair Brief 与 CaseRunSummary。
- 顺序：先完成状态一致性、语义证据、Golden 隔离、pack relocation replay 与 Pi 取消五个工程闸门，再执行 counted 真实模型五次 Golden。
- 约束：M2 本身仍不扩第二门语言；第二门语言已由 M3 明确为 JavaScript/TypeScript，不再等待额外方向决策。

### M2.2 无模型依赖的新功能：Case Bootstrap

- 状态：`proposed`
- 优先级：`deferred`，先完成 M3 多语言 QL 合成；当前继续要求用户提供 CodeQL 数据库。
- 详细计划：[M2.2 Case Bootstrap 新功能计划](./m2-2-case-bootstrap.md)。
- 目标：用户直接提供漏洞描述/补丁和源码目录；系统生成结构化 PreparedCase，已有数据库时检查绑定，缺失数据库时进入“检测—计划—审批—建库—验证”。
- 首版自动执行只支持 CodeQL CLI 明确声明的 `build-mode=none`，不运行目标项目构建脚本；autobuild/manual 只生成高风险计划。
- 工具边界：扩展现有 `codeql_database` 与 `codeql_workflow` action，不增加第四个公开工具，CLI 复用同一 Application API。
- 与 M2.1 的关系：无需 API/key，但仅在 R8 admission 收口完成后进入 `in_progress`；真实模型五次 counted Golden 仍等待获准凭据，Case Bootstrap 不能替代 4/5 门槛。

### M3 下一版：多语言 QL 合成

- 状态：`in_progress`
- 详细计划：[M3 多语言 CodeQL 查询合成](./m3-multilanguage-query-synthesis.md)。
- 产品目标：不是让 contracts 接受多个 language string，而是让系统为 Python、JavaScript/TypeScript、Java/Kotlin、C/C++ 写出通过 compile、真实 vulnerable/fixed 差分和 Query Pack replay 的 QL。
- 技术主线：统一 `TaintQueryIntent` + 独立 `QueryLanguagePack`；先用 probe query 确认 Source/Sink/节点 API，再由确定性 renderer 生成固定 QL 骨架，模型只负责安全语义和变体范围。
- 语言顺序：Python 成功率引擎与 JavaScript/TypeScript 为批次 A，Java/Kotlin 与 C/C++ 为批次 B，Go/C# 为 M3.1 候选。
- 验收：四语言 20 个 vulnerable/fixed cases，三候选内总计至少 16/20 differential success，且每门至少 4/5；所有成功 pack 必须 model-free relocated replay。
- LSP：按 [M3 CodeQL QL Language Server 集成](./m3-codeql-lsp-integration.md) 实现 headless TypeScript service；由 SessionRouter 按 L0.1 实测选择 shared/sharded topology，提供 diagnostics/definition/hover/completion 与独立 draft revision loop；CLI compile 保持权威，故障自动降级且不新增 Pi 公共工具。
- R8 中直接影响生成循环的 case budget、终态 stop 和 strict path 修复并入 M3 G0；其余基础设施不再抢占多语言生成主线。

### M4：Pi 真实 QL 链路成功

- 状态：`accepted`
- 详细计划：[M4 Pi 真实 QL 链路成功](./m4-evidence-driven-autonomous-query-synthesis.md)。
- 唯一目标：项目、漏洞信息和 CodeQL 数据库交给 Pi 后，由 Pi 自己确定 Source/Sink、生成和修订 QL，并通过真实 compile/analyze 得到正确 code flow，最后交付可重放 Query Pack。
- 实现范围：只做直接服务成功率的 project/vulnerability 输入、Source/Sink probe、LSP draft loop、三候选 CLI 验证与修复反馈。
- 明确延后：semantic variant、hard negative、自动建库、新语言、复杂 evidence/知识图谱、共享 LSP 拓扑优化和 TUI 重做。

### Pi Native 真实失败基线与优先修复

- 真实 `gpt-5.6-luna` + kohya_ss 测试没有 finalize；验证器正确拒绝了错误查询。
- 实际启动 2 个 workflow、提交 6 个候选，突破了用户要求的 3 候选 case 总预算；两个耗尽 run 仍保持 `running`，最终回答又错误报告为 3 个候选。
- 主要失败不是 Source/Sink 推理，而是 Python new DataFlow module/import/type、分号和 `@kind` 等确定性样板。
- M3 G0 只收口直接影响生成循环的 case identity、终态响应和 strict path；随后立即进入 Python probe/intent 与 JavaScript/TypeScript Language Pack，不再把完整 R8 当作独立产品版本。
- 完整证据与回归门：[Pi Native kohya_ss 真实失败基线](./m2-pi-native-real-failure-kohya.md)。

## 阶段计划

| 阶段 | 状态 | 交付物 |
| --- | --- | --- |
| 明确产品输入、输出和自主权边界 | `completed` | 产品边界与典型用户流程 |
| 确定 Pi 与 Workflow Controller 边界 | `completed` | Agent/Controller 接口与状态机 |
| 设计 TypeScript 模块与数据契约 | `completed` | 模块图、TypeBox Schema、事件协议 |
| 实现 M0 工程基座 | `completed` | 原子 owner-token 锁目录、失效接管、非所有者释放保护及多进程压力验收完成；本轮 POSIX/macOS 验证通过，Windows process-tree cleanup/CI 未纳入支持声明 |
| 建立 Golden Cases 与 V1 基线 | `completed` | 共享 manifest/schema、vulnerable/fixed 对照和 reference-query truth baseline 已通过真实 CodeQL 验收 |
| 实现最小 V2 原型 | `in_progress` | M2 Python compile/analyze/differential/Query Pack 基线；真实生成 benchmark 并入 M3 G1 |
| 实现多语言 QL 合成 | `in_progress` | Python、JavaScript/TypeScript、Java/Kotlin、C/C++ Language Pack，probe→intent→render→compile→差分→Query Pack 闭环 |
| 实现 Pi 真实 QL 链路 | `pending` | 项目 + 漏洞 + CodeQL DB → Source/Sink probe → LSP draft repair → CLI 验证 → 可重放 Query Pack |
| 实现 Case Bootstrap | `pending` | 暂缓；漏洞描述/补丁 intake、PreparedCase、数据库检测/计划/审批、无构建建库、验证与 workflow handoff |
| 与 V1 对跑并作出迁移决策 | `pending` | 对比报告和 Go/No-Go 决策 |

## 主要风险

1. Pi 是 Agent Loop，不提供持久化工作流、沙箱和生产任务调度。
2. 全量重写可能丢失 V1 已积累的 CodeQL 修复逻辑、测试和语言知识。
3. TypeScript 改善工程一致性，但不会天然提高生成查询的准确率。
4. 如果只优化“生成”，而缺少双版本和正负样本验证，V2 不会形成真正壁垒。
5. Pi 项目与包名仍在快速演进，需要锁定版本并建立适配层，避免业务代码直接依赖不稳定 API。
6. `autobuild` 或手工构建可能执行不受信任脚本、访问网络并修改工作区，必须有审批、隔离和执行记录。
7. CodeQL QL Language Server 使用长驻 stdio 和异步 diagnostics；若不严格关联 URI/version、限制输出并在 Application close 时清理，会产生跨候选串线、进程泄漏或假成功。LSP 必须可降级，不能取代 CLI 权威验收。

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
- 2026-08-24：Pi Native kohya_ss 真实模型 diagnostic 失败：两个 workflow 共 6 个候选均未通过，最终候选因缺少 `@kind` 在 analyze 阶段失败；同时发现 case 总预算可通过新建 run 绕过、耗尽 run 不进入终态、compile/analyze 诊断级联和最终摘要少报候选。新增真实失败基线，查询合成可靠性修复优先于增加 token、重复运行或扩语言。
- 2026-08-24：按用户反馈补齐 Pi 原生可见性：新增 `/codeql` 帮助、`/codeql-generate` 自然语言入口和无参数 `/codeql-status` 的友好行为；Extension 使用宿主 Pi 的 status/widget/working UI 持续展示阶段、run-id、候选轮次、编译、vulnerable/fixed 结果、Code Flow、diagnostics 与 Query Pack 路径；工具 transcript 改为可展开的结构化 JSON。该改动不引入第二 Agent，状态事实仍来自 Core/Application。
- 2026-08-24：根据 Pi 原生视觉反馈收敛信息密度：idle 只保留 `CodeQL ready` footer，widget 仅在运行时出现且最多两行，完成/失败短暂显示一行后在 `agent_settled` 收起；隐藏常驻命令、绝对路径和空占位符，`/codeql-status`/doctor 默认输出人类摘要，`--json` 才输出原始 JSON。
- 2026-08-24：完成 R1-R7 Pi native 失败修复主体：case ledger/`budget_exhausted`、`PythonPathQueryDraft` renderer、metadata preflight、两阶段 compile、阶段 Repair Brief 和 `CaseRunSummary` 已落地；真实 kohya_ss 候选为 1 result/1 flow、fixed 0，Query Pack replay 通过，V2 check 为 65 passed。随后对抗复核发现只改 `timeout_ms` 可获得新 case 预算、第三次失败响应仍要求 revise、strict path 可被 basename 满足、伪 metadata 注释可放行，因此 R1/R3/R4/R6/R7 验收重开，进入 R8 收口；C6 继续等待。
- 2026-08-24：用户明确下一版必须以“成功写出 QL、支持更多语言”为中心，纠正继续扩展验收基础设施的优先级。新增 M3 多语言查询合成计划：Python + JavaScript/TypeScript 为批次 A，Java/Kotlin + C/C++ 为批次 B；以 probe evidence、统一 intent、独立 Language Pack 和确定性 renderer 提升生成成功率，并以四语言 20-case differential benchmark 验收。R8 降为 M3 G0 的最小支撑，M2.2 Case Bootstrap 暂缓。
- 2026-08-24：M3 G0/G1 开始：新增 `TaintQueryIntent`、`ProbeEvidence`、`LanguageCapability` 和 `TaintQueryCandidate` 契约；Core 实现独立 Python、JavaScript/TypeScript、Java/Kotlin、C/C++ Language Pack，并将 workflow/CLI 的 qlpack 选择改为按语言。CodeQL 2.26.1 对四个隔离 renderer fixture 的真实 compile 全部通过；当前仅标记四语言 `generated`，尚未把 compile 结果冒充 differential/20-case 完成。
- 2026-08-24：M3 probe 主链路接通：`codeql_query action=probe` 通过 Core/runner 为 Source、Sink 分别生成 `@kind problem` 查询，在 vulnerable DB 上执行并持久化 `ProbeEvidence`；CLI 提供 `query probe <run-id> --intent <file>`。四语言 path/source/sink renderer compile 全部通过，且 kohya_ss 外部 Python DB 的真实 Source/Sink probe analyze 返回 `passed`。M3 仍保持 `in_progress`，未声明四语言 differential 或 20-case 完成。
- 2026-08-24：新增 M3 real Golden gate：复用 V1 manifest 但禁止读取 reference query，四门语言各执行一次结构化 intent 的真实 vulnerable/fixed differential；Python、JavaScript、Java、C/C++ 均为 1 result/1 flow、fixed 0，严格 Source/Sink 位置通过。新增 JavaScript Golden，并修正 Java Golden 的真实 sink 行号。当前仅完成 4/20，未进入语言 `differential` 支持等级，也未运行 LLM 生成率 benchmark。
- 2026-08-24：M3 real Golden gate 扩展至 8/20：新增 Python SQL injection、Java command injection、C/C++ command injection、JavaScript path traversal；8 个 case 均通过真实 probe、renderer compile、vulnerable/fixed differential（1 result/1 flow 对 fixed 0）、严格 endpoint 语义和 relocation 后 CLI replay。V1 8-case reference baseline 重建并通过，V1 real 为 8 passed；V2 `check` 为 74/74、integration 18/18、Pi RPC E2E 通过。M3 仍为 `in_progress`/全局 `generated`，剩余 12 case、variant/hard-negative 和真实模型生成率 benchmark 未完成。
- 2026-08-24：M3 deterministic 20-case gate 完成：manifest 与 reference baseline 扩展至 20 个 case，四门语言各 5/5；Python、JavaScript/TypeScript、Java/Kotlin、C/C++ 全部通过真实 Source/Sink probe、renderer compile、vulnerable/fixed differential（1 result/1 flow 对 fixed 0）、strict endpoint 和 relocated Query Pack CLI replay。旧的 C/C++ unsafe-copy 实验因 build-mode=none 不产生跨 helper flow，改为真实可验证的 `cpp_popen_command_injection`，没有放宽 gate。M3 仍保持 `in_progress`：LLM 生成率、三候选预算统计、hard-negative/variant validation 尚未执行。
- 2026-08-24：接受 V2 集成 CodeQL QL Language Server。依据官方当前 TypeScript client/workspace 语义，设计无 VS Code runtime 依赖的 headless service：单个长驻 server 服务四语言、多 pack workspace，支持 diagnostics/definition/hover/completion；LSP draft revision 不占用三次 CLI candidate budget，CLI compile/analyze 保持权威，transport/configuration 故障自动降级。
- 2026-08-25：L0 protocol discovery 完成：CodeQL 2.26.1 实测支持 definition、hover、completion 和动态 workspace capability，TypeScript headless spike/依赖方向/clean shutdown 通过；组合四 workspace 时 C/C++ 合法 diagnostics 无通知，单 workspace 正常。复核确认 synchronous、visible set、workspace layout 和 search path 等变量尚未隔离，因此新增 L0.1 compatibility matrix 与 D-017 proposed；在实测前不把 timeout 归因于 C++，也不冻结单 session topology。
- 2026-08-25：L0.1 基座完成：protocol runner 支持 async/synchronous、active visible set、one-by-one dynamic workspace、cold/warm common cache、三种 search-path、真实 definition/hover/completion 结果、diagnostics quiet window、完整时间线和进程清理；`test:l0-lsp:snapshot` 与 `test:lsp:conformance` 分离。13-cell full snapshot 为 13/13 clean shutdown；workspace add 与 qlpack watched update 的 20 秒语义复跑证明实际解析图刷新，all-visible 全量预标记和短窗口 qlpack update 仍有负观察，D-017 shared/sharded topology 尚未冻结，M3 LSP 保持 `in_progress`。
- 2026-08-25：用户收缩并接受 M4 唯一目标：给 Pi 真实项目、漏洞信息和 CodeQL 数据库，让 Pi 稳定跑出验证通过的 QL Source→Sink 链子并交付可重放 Query Pack。semantic variant、hard negative、自动建库、新语言、复杂 evidence 系统、共享 LSP 拓扑优化和 TUI 重做全部移出本轮；只保留 Source/Sink probe、隔离 LSP draft loop、三候选 CLI 修复验证及其必要的预算/诊断正确性。
- 2026-08-25：M4 Gate B/C 开始落地：新增不消耗正式候选预算的 `QueryDraftExecutionPort`、隔离 headless CodeQL LSP draft session、文件/行/列 diagnostics、definition/hover/completion 观察、LSP error gate 与 degraded CLI fallback；Pi/CLI 暴露 `codeql_query draft` / `query draft`。真实 Python Golden 已通过 invalid→clean draft、probe、1 result/1 flow、fixed 0 和 relocated Query Pack replay；真实模型 Gate D 与自主 Source/Sink 成功率仍未执行，M4 不标记完成。
- 2026-08-25：补齐独立 draft revision budget：默认 6 次、硬上限 10 次，持久化 revision 计数且不影响三候选 case budget；第 7 次默认 draft 返回 `QUERY_BUDGET_EXCEEDED`。CLI timeout/cancel 会关闭 LSP session，避免草稿阶段泄漏进程。
- 2026-08-25：正式 verify 现在返回并落盘 compact case outcome；`terminal_reason` 明确区分通过、普通候选失败、取消和三候选耗尽，第三次失败后 Core 原子保存 `budget_exhausted` 摘要。真实 Python/JavaScript command-injection fixture 均通过 probe、LSP invalid→clean、CLI vulnerable `1 result/1 flow`、fixed `0` 与 Query Pack relocation replay；V2 `lint` 及全量 83 tests 通过。M4 仍为 `in_progress`，未执行真实模型成功率门槛。
- 2026-08-25：强化 LSP 进程生命周期：关闭不再只等待 shell wrapper，而是校验 detached process group，必要时 TERM/KILL；L0 13-cell snapshot 为 13/13 clean shutdown，回归后无残留 Language Server/JVM。M3 LSP 仍保持 `in_progress`。
- 2026-08-26：修复跨语言 candidate admission 与 compile repair guidance：Core 在 probe evidence hydration 后拒绝与 workflow Language Pack 不一致的候选，并按目标语言生成结构化修复提示；Pi guidance 调整为先确定 Source/Sink 严格位置、再启动 workflow，避免 fixed database 的 strict semantic admission 被错误顺序阻塞。相关 M2 workflow、Pi guidance 回归通过。
- 2026-08-26：新增 `test/m4-golden-real.mjs`/`test:m4-golden-real` 作为真实模型 Gate D 执行器：外部 wrapper 必须返回 provider/model/adapter/usage metadata 和结构化 intent，真实 probe、LSP draft、CLI compile/analyze、fixed optional differential 与 relocated Query Pack replay 才能计数；本地 5-run deterministic wrapper smoke 仅为 diagnostic。当前无真实模型 wrapper/API key，Gate D 未执行，M4 仍为 `in_progress`。
- 2026-08-26：M3 deterministic 20-case 真实 CodeQL 回归已在分段运行中完成 20/20；fixed 缺失模式已单独验证为 non-blocking `not_run` 并可 replay。该证据不替代 M4 真实模型成功率，也不改变 LSP 及 M4 的未完成状态。
- 2026-08-26：为提高 Pi 真实 Source/Sink 推断成功率，M4 evaluator 新增有界 vulnerable source context（确定性排序、语言扩展筛选、忽略构建/依赖目录、文件与总字节限制），并新增 `m4-pi-host-wrapper.mjs` 复用宿主 Pi CLI JSONL，不接入特定模型 SDK。外部 wrapper 环境改为显式白名单，包含必要的宿主 provider/base URL 与 `PI_CODING_AGENT_DIR`，不转发任意密钥环境。
- 2026-08-26：实际尝试宿主模型时 Anthropic 返回 403、openai-codex 返回 WebSocket transport failure；无有效模型输出，未计入 Gate D。真实模型门槛仍为 `in_progress`，不能用 deterministic wrapper smoke 替代。
- 2026-08-26：修复 fixed optional 与语义验真的边界：所有 `user_provided` case（包括无 fixed database）在 workflow start 前都必须给出 exact Source/Sink 文件与行；fixed 缺失只跳过 fixed=0 differential，不允许任意 probe flow 代替漏洞定位。新增回归测试并通过。
- 2026-08-26：将生产 `CodeqlLspDraftRunner` 从“每个 draft 一个 server”改为 Application 级 shared stdio session：四个 stable scratch pack roots、唯一 URI/revision、active visible 清理、串行 draft、workspace watched update、三次 circuit breaker 和 Application close 资源回收均接通。单 Application 四语言 20-case real harness 通过，L0 conformance 13/13 通过；L0.1 重复压力、故障注入、真实模型 LSP A/B 仍未完成。
- 2026-08-26：使用 piagent 内置 OpenAI channel `openai-codex/gpt-5.6-luna` 完成真实 Python Gate D counted 5-run，4/5 成功；成功样本均通过真实 Source/Sink probe、LSP draft、CLI vulnerable/fixed differential 和 relocated Query Pack replay。host wrapper 增加直接 `.mjs` 执行入口、schema issue feedback 与 `PURE_AUTO_CODEQL_M4_PI_NO_EXTENSIONS` provider 隔离开关；JavaScript/TypeScript 5-run、Java/Kotlin 与 C/C++ 真实模型 case 仍待执行，因此 M4 继续 `in_progress`。
- 2026-08-26：按真实产品路径直接启动 piagent OpenAI native loop 分析 `bmaltais/kohya_ss` command-injection 项目。首轮发现仅用 `subprocess.run` 参数作为 sink 会在 fixed DB 产生误报；补充结构化 Python call-site keyword constraint 后重跑成功：单 workflow、1/3 正式候选、1 次 clean LSP draft，CLI vulnerable `1 result/1 flow`、fixed `0`，workflow finalized 为 `differential`，独立 Query Pack replay 通过。该结果确认 native Pi→probe→LSP→CLI→pack 链路可用；M4 仍需其他语言的真实模型成功率验收。
- 2026-08-26：按真实产品路径使用 `openai-codex/gpt-5.6-luna` 分析公开 GHSA-vf9j-h32g-2764 的真实 TypeScript 项目 `mcp-package-docs`。真实模型先经历 sink matcher、候选 schema 和 `DataFlow`/`TaintTracking` 失败反馈；修复 JavaScript/TypeScript 的对象解构 `PropRead`、文件/行约束、本地包装函数调用 matcher，以及 taint intent 使用 `TaintTracking::Global` 后，单 workflow 以 1/3 候选通过：probe Source `src/package-docs-server.ts:676`、Sink `:763`，LSP draft clean，CLI vulnerable `1 result/1 flow`、fixed `0/0`，workflow finalized 为 `differential`。独立 CLI relocated Query Pack replay 同样通过；该真实案例证明了 JS/TS 本地 wrapper 与字符串拼接传播已接入主链路，但 M4/M3 LSP 仍未整体完成。
- 2026-08-26：继续使用 `openai-codex/gpt-5.6-luna` 直接分析公开 GHSA-3p24-9x7v-7789 的真实 Java 项目 Emissary 8.42.0/8.43.0。首个 candidate 的 probe/LSP 均通过但 CLI 无 flow，暴露跨对象字段传播缺口；随后新增 `additional_flow_steps` 有向 contract、Java fully-qualified property matcher 与 sanitizer-aware parameter bridge，并同步修正 Java constructor guidance。native Pi 第二个 candidate 在同一 workflow 内依据失败反馈通过：vulnerable `1 result/1 flow`、fixed `0`、differential finalize；独立 relocated Query Pack replay 通过。当前已有 Python、JS/TS、Java 三个真实项目链路成功证据，C/C++ 真实模型 case、LSP A/B 和整体 Gate D 仍未完成。
- 2026-08-26：继续使用 `openai-codex/gpt-5.6-luna` 直接分析公开 GHSA-4927-23jw-rq62 的真实 C/C++ 项目 moonlight-common-c。native Pi 在同一 workflow 内经历 1 个被真实 CLI 拒绝的 source 行候选后，第二个候选通过 field property→fortified `strcpy` source argument 的 LSP draft、CLI compile/analyze 差分和 finalize：vulnerable `1 result/1 flow`、fixed `0`、verification level `differential`，正式预算 `2/3`。native 独立 replay 与产品 `query-pack verify` relocated replay 均通过，且 Pi 退出后无残留 LSP/CodeQL 进程。当前已具备 Python、JS/TS、Java、C/C++ 四类真实成功样本；M4 仍保持 `in_progress`，因为 JS/TS 5-run 4/5 统计、真实模型 LSP A/B 及整体 Gate D 收口尚未完成。
- 2026-08-26：完成 JS/TS 第 5 次真实 OpenAI native Pi 独立运行，`mcp-package-docs` candidate `1/3` 经 LSP draft、CLI differential 和产品 relocated Query Pack replay 均通过（vulnerable `1 result/1 flow`、fixed `0`），对应 replay run `run_mta7iq59_hnprwemi71`。JS/TS Gate D 子门槛达到 `4/5`；四语言真实端到端样本均已有，但 M4 与 M3 LSP 仍不能标记完成，LSP A/B、故障注入和整体准入仍待执行。
- 2026-08-26：继续用真实 OpenAI native Pi 分析 upstream `materialsproject/pymatgen` CVE-2024-23346，首次运行暴露 Python 无 keyword call sink 渲染非法 `and true` 的通用缺口；修复 renderer 后第二次运行以 `1/3` candidate 通过 Source/Sink probe、clean LSP draft、CLI vulnerable `1 result/1 flow`、fixed `0/0` 和 finalize。产品 `query-pack verify` relocated replay run `run_mtaa2g5t_6flald9oou` 通过，Pi 退出后无残留进程。该样本将真实模型覆盖从命令注入扩展到 `eval` 代码执行；M4/M3 LSP 仍保持 `in_progress`，继续换项目验证通用性。
- 2026-08-26：继续用真实 OpenAI native Pi 分析 `tomas/network` GHSA-vvh2-82c7-ppfg。首轮候选被真实 CLI 拒绝为跨平台误报，暴露 JS/TS renderer 在 module alias 与 file/symbol/line location 组合下的通用缺口；修复为 location-aware AST call anchor，并补齐 parameter 声明约束后，第二次 native run 在 `1/3` candidate 下通过 LSP draft、CLI vulnerable `1 result/1 flow`、fixed `0`、differential finalize 和 relocated replay。该结果不是项目特例，M4/M3 LSP 仍保持 `in_progress`，继续以新真实漏洞项目验证跨语言通用性。
- 2026-08-26：继续用真实 OpenAI native Pi 分析 `@akoskm/create-mcp-server-stdio` GHSA-3ch2-jxxc-v4xf。首轮 native 回合暴露模型对 TypeScript destructured `PropRead`、匿名 callback `symbol` 和 endpoint 行号的理解缺口；补充通用 JS/TS guidance 后，Pi 在同一真实项目重跑中自主完成 `PropRead port`→匿名回调 `exec` 的 Source/Sink probe、clean LSP draft、CLI vulnerable `1 result/1 flow`、fixed `0`、differential finalize 和产品 relocated replay（`run_mtacrwar_8vt50qt663`）。该成功不是项目特例，M4/M3 LSP 仍保持 `in_progress`，继续换项目验证通用性。
- 2026-08-27：继续用真实 OpenAI native Pi 分析 `alfonsograziano/node-code-sandbox-mcp` GHSA-5w57-2ccq-8w95。首轮真实 CLI 已得到 `1 result/1 flow`，但严格语义门禁发现 typed destructuring 的 Source 应为属性绑定行 `10`，而初始 manifest 错写成类型注解行 `12`；新增通用 JS/TS endpoint guidance 后，第二轮以 `1/3` candidate 完成 probe、clean LSP draft、CLI vulnerable `1/1`、fixed `0/0`、differential finalize。产品 relocated replay run `run_mtadl57i_ou9btz9zul` 通过且进程清理完成；该修复没有放宽语义门禁或添加项目特例，M4/M3 LSP 继续保持 `in_progress`。
- 2026-08-27：继续用 `openai-codex/gpt-5.6-luna` 直接分析公开 [GHSA-3q26-f695-pp76](https://github.com/advisories/GHSA-3q26-f695-pp76) 的 `cyanheads/git-mcp-server`。首轮真实 probe/CLI 已命中 `1 result/1 flow`，但 workflow start 冻结了近似 Source/Sink `logic.ts:108/164`，而 CodeQL 实际 endpoint 为参数绑定 `:49` 与本地 promisified `execAsync(command)` 调用 `:169`；严格语义门禁拒绝该候选。随后把“注释/import/type-only/try/assignment/wrapper definition/nearby argument 不是端点，本地 wrapper 用 invocation，probe endpoint 覆盖 validation 和 intent”固化为通用 Pi guidance。第二轮 native run `run_mtaejpvq_mmqjscv0z7` 以 `1/3` candidate 通过 clean LSP draft、CLI vulnerable `1 result/1 flow`、fixed `0/0` 和 workflow finalize；产品 relocated `query-pack verify` run `run_mtaes5i9_ryh4e0wssw` 为 `differential/passed`，compile `5373ms`，无残留进程。该真实反馈闭环没有项目特例或门禁放宽，继续证明跨项目通用性；M4/M3 LSP 仍为 `in_progress`，真实模型 LSP A/B、故障注入和重复压力尚未完成。
