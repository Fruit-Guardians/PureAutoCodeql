# M3：CodeQL QL Language Server 原生集成

- 状态：`accepted`
- 实施状态：`in_progress`
- L0：`completed`（协议发现）；L0.1：`in_progress`（session/workspace 隔离矩阵）
- 日期：2026-08-25
- 适用范围：V2 TypeScript workspace
- 核心目标：利用 CodeQL Language Server 提高真实 QL 生成和修订成功率，而不是只给界面增加语法提示

2026-08-25 本地复核：`npm run check` 与 Pi RPC E2E 通过；基于现有 snapshot 执行 `node test/lsp-conformance.mjs` 仍因 `qlpack update notification did not produce clean diagnostics plus actual symbol resolution` 返回非零。因此 L0.1 不能标记完成，当前 protocol spike 也不能作为生产适配器。

## 最终设计结论

V2 实现一个 **headless、原生 TypeScript、面向 Agent 的 CodeQL QL Language Service**：

- 默认每个 V2 Application/CodeQL distribution 复用一个长驻 `codeql execute language-server` 进程；session topology 隐藏在 router 后，由 L0.1 实测决定重型 pack 是否需要确定性分片。
- 使用标准 LSP lifecycle、workspace、document、diagnostics、definition、hover、completion 能力，并兼容 CodeQL 专用通知。
- 不依赖 VS Code runtime；Pi、CLI、CI、未来 SDK 使用相同的 Core Port 和 adapter。
- LSP 负责 draft 阶段的快速语法、类型、import、谓词和成员解析反馈；CodeQL CLI compile/analyze 继续负责权威准入和数据库验证。
- LSP 修订不占用三个真实候选的 compile/analyze 预算；但有独立、严格有界的 draft revision 预算。
- Language Server 故障自动降级到 CLI，不允许把 transport/configuration 故障误判成 QL 错误。

这里的 LSP 是 **QL 查询语言服务**，不是被分析项目的 Python、JavaScript、Java 或 C/C++ 源语言 LSP。

## 依据官方客户端语义，而不是复制 IDE

GitHub 当前 CodeQL VS Code 扩展的关键行为是：

- 以 `codeql execute language-server --check-errors ON_CHANGE` 启动一个长驻进程；
- 使用 stdio 与标准 Language Client 通信；
- 监听 `.ql`、`qlpack.yml` 和 `codeql-pack.yml`；
- 通过 workspace folders 让一个 Language Server 解析多个 QL pack；
- 同步 `codeQL` configuration；
- 发送 `textDocument/codeQLDidChangeVisibleFiles` 专用通知。

V2 对齐这些协议语义，但不引入绑定 VS Code API 的 `vscode-languageclient`。`codeql-runner` 直接依赖并固定兼容版本的 `vscode-jsonrpc` / `vscode-languageserver-protocol`，实现轻量 headless client。这样可复用成熟的 framing、request cancellation 和 LSP 类型，又不把 VS Code、Pi 或 UI 带入 Core。

## 产品工作流

```text
漏洞证据 + TaintQueryIntent
              │
              ▼
 deterministic renderer / Agent draft
              │
              ▼
      QL draft validation loop
   diagnose → definition/hover/completion
              │
      bounded structured repair
              │
              ▼
       candidate admission
              │
              ▼
 CLI check-only → full compile → database analyze
              │
              ▼
 vulnerable/fixed differential → Query Pack
```

### 两类预算必须分开

1. `draft_revision_budget`：默认 6、硬上限 10，只允许 LSP 检查和结构化修订，不运行数据库；用于消除 import、语法、类型和 API resolution 错误。
2. `candidate_budget`：保持 case 级最多 3 次；只有进入 CLI compile/analyze 的候选才消耗，用于验证 Source/Sink 语义、flow 和差分。

这样可以把确定性 QL 错误在便宜阶段收敛，不再用三个昂贵候选反复试分号、module、类型或成员名，同时仍防止 Agent 无限循环。

## 分层架构

```text
Pi Extension / CLI / CI / SDK
              │
              ▼
        Application API
              │
              ▼
      QueryWorkflowService
              │
              ▼
   QlLanguageServicePort             Core
              │
              ▼
HeadlessCodeqlLanguageService       codeql-runner
   ├── SessionRouter
   ├── WorkspaceManager
   ├── DocumentRegistry
   ├── vscode-jsonrpc transport
   ├── LSP capability router
   ├── diagnostics stabilizer
   └── process supervisor
              │ stdio
              ▼
 codeql execute language-server
              │
              ▼
   CodeqlQueryRunner CLI gates
```

强制边界：

- Core 不导入 raw LSP、JSON-RPC、Node child process 或 Pi 类型。
- Pi Extension 不启动 LSP、不拼接 CodeQL 参数、不维护 document/session 状态。
- Language Service 不读取 workflow manifest 决定预算、阶段或差分结果。
- LSP clean 只表示 `draft_diagnostics_clean`，绝不等于 `compiled`。
- CLI/LSP 冲突以 CLI 为准，并记录 adapter consistency failure。

## Contracts 与 Core Port

Contracts 增加协议无关、版本化结构：

- `QlDraftDocument`：draft id、revision、language family、QL text、workspace/pack ref；
- `QlPosition` / `QlRange`：对外统一 1-based，adapter 负责 LSP 0-based 转换；
- `QlDiagnostic`：severity、message、range、source、code、related information；
- `QlSymbolLocation`：definition URI、range、pack identity；
- `QlHover`：有界 markdown/plaintext、range；
- `QlCompletionItem`：label、kind、detail、insert text，严格限量；
- `QlLanguageCapabilities`：diagnostics/definition/hover/completion/workspace folder support；
- `QlLanguageServiceHealth`：`available | degraded | unavailable`、CLI version、capabilities、restart count 和最近错误类别；
- `QlDraftReport`：`clean | errors | degraded | cancelled`、revision、diagnostics、repair evidence、elapsed、fallback reason。

Core Port 使用产品语义，不照搬整个 LSP：

```ts
interface QlLanguageServicePort {
  diagnose(request: QlDraftRequest, options: CodeqlOperationOptions): Promise<QlDraftReport>;
  definition(request: QlSymbolRequest, options: CodeqlOperationOptions): Promise<readonly QlSymbolLocation[]>;
  hover(request: QlSymbolRequest, options: CodeqlOperationOptions): Promise<QlHover | undefined>;
  complete(request: QlCompletionRequest, options: CodeqlOperationOptions): Promise<readonly QlCompletionItem[]>;
  health(options: CodeqlOperationOptions): Promise<QlLanguageServiceHealth>;
  close(): Promise<void>;
}
```

definition/hover/completion 的可用性由 initialize capabilities 决定；不支持时返回结构化 `unsupported`，不得猜测或静默伪造。

## `codeql-runner` 内部实现

```text
packages/codeql-runner/src/lsp/
├── codeql-language-service.ts    # QlLanguageServicePort adapter
├── session-router.ts             # shared/sharded topology 与 circuit breaker
├── language-server-session.ts    # 单进程 lifecycle/capability negotiation
├── workspace-manager.ts          # workspace folders、qlpack、pack graph
├── document-registry.ts          # URI/revision/open/close/visible state
├── diagnostics-stabilizer.ts     # publishDiagnostics 关联与完成判定
├── capability-router.ts          # diagnostics/definition/hover/completion
├── process-supervisor.ts         # spawn/cancel/restart/process-tree cleanup
└── lsp-normalizer.ts             # range/URI/markup/error 规范化
```

使用 `vscode-jsonrpc` 的 Node stream reader/writer，不自行实现 `Content-Length` parser。使用 `vscode-languageserver-protocol` 的协议类型，但所有对外返回必须转换为 contracts DTO。

现有 `ProcessPort.execute()` 继续服务一次性 CLI 命令；Language Server 使用独立的长驻 `InteractiveProcess` adapter，避免把一次性 ProcessPort 扭曲成双向连接。

## Session routing 与多 workspace 设计

Language Server 生命周期绑定 CodeQL distribution/pack graph，而不是数据库。默认共享 session，但 Core 和上层 API 不感知实际 session 数量：

1. Application 首次请求 LSP 时由 `SessionRouter` 懒启动默认 shared session。
2. initialize 带入 V2 管理的 workspace folders 和明确 client capabilities。
3. 每个 `QueryLanguagePack` 在稳定 scratch workspace 中拥有真实 `qlpack.yml`/`codeql-pack.yml`；Python、JavaScript/TypeScript、Java/Kotlin、C/C++ 同时由一个 server 服务。
4. 新 pack graph 通过 `workspace/didChangeWorkspaceFolders` 加入；服务器不支持动态 workspace 时才执行受控 restart。
5. pack manifest/lock 变化通过 `workspace/didChangeWatchedFiles` 通知；变化期间对应 workspace 暂停 draft admission，避免读到半更新依赖。
6. CodeQL executable 或 CLI version 改变时废弃整个 session；普通候选变化只更新 document，不重启 server。
7. 若 L0.1 证明某类 pack 在 shared session 中存在可复现 starvation，router 可以按 pack graph/resource class 确定性分片；不得因单次 timeout 临时随机新建进程。
8. Application close、Pi reload/退出、CLI 结束、测试 teardown 均关闭 router 管理的全部 session；超时后终止完整进程树。

数据库不进入 LSP workspace key，因为 Language Server 负责 QL/pack 解析，数据库执行由 CLI runner 负责。

### Stable scratch workspace

不要把每个 `runs/<run-id>/candidates/<id>` 都注册为 workspace folder。为每个 pack graph 创建稳定 scratch pack：

```text
<runtime-cache>/ql-lsp-workspaces/
├── python/<pack-digest>/qlpack.yml
├── javascript/<pack-digest>/qlpack.yml
├── java/<pack-digest>/qlpack.yml
└── cpp/<pack-digest>/qlpack.yml
```

QL 文本通过 didOpen/didChange overlay 发送；只有 qlpack/lock 等 pack 元数据需要真实落盘。最终候选仍写入 run artifact 并由 CLI 独立验证，scratch workspace 不是交付产物。

## Document 与 diagnostics 正确性

`publishDiagnostics` 是异步通知，是最容易产生假成功和跨候选串线的部分：

1. 每个 draft revision 使用不可复用的 URI；URI 位于对应 scratch pack 下。
2. registry 只接受 URI 和当前 revision 匹配的 diagnostics；关闭后的通知丢弃。
3. didOpen 后发送 `textDocument/codeQLDidChangeVisibleFiles`，将当前 draft 标记为可见；完成后 didClose 并移除。
4. 收到该 URI 的首次 diagnostics 后进入短 quiet window，以吸收同一轮更新；“收到空数组”与“从未收到通知”必须严格区分。
5. 无通知超时属于 `language_service_timeout`，立即走 CLI fallback，不能判为 clean。
6. 同一 server 初版允许有界并发，但每个 workspace/URI 的事件独立；压力测试证明无串线后才提高并发度。
7. cancel 时对 request 发送 `$/cancelRequest`；diagnostics 任务通过 didClose 撤销文档并停止等待。

## Agent-oriented intelligence

LSP 不只返回红线，而要转化为能让 Agent 修复 QL 的证据：

- unresolved import/type/predicate/member：在错误 range 调用 definition/hover；必要时在同一 namespace 调用 completion。
- arity/type mismatch：保留 hover signature 和相关 declaration range。
- deprecated API：保留 LSP code/message，并由 Language Pack 映射到当前 capability replacement。
- completion 只返回与错误 token、namespace 和 Language Pack allowlist 相关的前 N 项，禁止把上千个 symbol 塞进模型上下文。
- definition 指向 pack 内 QLL 时，只读取 declaration 周围的有界窗口，并记录 pack/version；不把整个标准库文件交给模型。

形成的 `QlRepairEvidence` 必须说明：错误字段、准确位置、服务器消息、可用定义/签名和建议修改的 intent/capability 字段。模型不直接接收原始 JSON-RPC transcript。

## Candidate admission 与 CLI 权威性

```text
metadata preflight
  → LSP draft loop
     ├─ errors: bounded repair，不消耗 candidate round
     ├─ clean: 进入 candidate admission
     └─ degraded: CLI check-only fallback
  → CLI query compile --check-only
  → CLI full compile
  → vulnerable/fixed analyze
```

- LSP errors 可以拒绝一个 draft revision，但不能单独将正式 candidate 标记为 compile failed。
- 只有 CLI compile 被记录为 `QueryCompileObservation.status=passed|failed`。
- LSP clean 后 CLI 失败：以 CLI 为准，将冲突归类为 `LSP_CLI_INCONSISTENT`，触发 workspace/configuration 诊断，不直接消耗新的 Agent 修订。
- LSP error 但 CLI fallback 通过：session 立即进入 degraded，当前 draft 以 CLI 结论继续。
- probe query 同样经过 draft validation，但 probe 成功仍要求真实 database analyze 和 Source/Sink 位置证据。

Pi 不增加第四个公开工具。现有 `codeql_query` 增加 `draft` action，返回 `QlDraftReport`；`verify` 只接受已经通过 draft admission 或明确走过 CLI fallback 的候选。CLI/CI 使用同一 Application API。

## 配置与版本适配

- 启动默认与官方当前客户端一致使用 `--check-errors ON_CHANGE`。
- 初始化时记录 server capabilities，不假定 definition/hover/completion 一定存在。
- workspace folder、configuration、watched files 和 CodeQL 专用 visible-files notification 都有协议契约测试。
- `workspace/configuration` 只返回 V2 白名单配置；additional pack roots 来自规范化的 WorkspaceManager，不接受模型提供的任意路径。
- 建立 `CodeqlLanguageServerCompatibility` 表：CLI version range、已验证 capabilities、已知 workaround、最低/最高协议行为。
- CI 使用项目固定版本做确定性 gate，并定期对最新稳定 CodeQL bundle 跑兼容性 job；新版本异常只降低 LSP health，不破坏 CLI 主链路。

## 故障恢复与安全

- `shell: false`，仅本地 stdio，不监听网络端口。
- 初始化、diagnose、symbol request、shutdown 各自有 timeout，并传播 AbortSignal。
- 单帧/单消息/diagnostic count/markup/completion list/stderr tail 均有硬上限。
- stderr 持续 drain，保存有界、脱敏 tail；默认不保存完整协议 trace。
- transport crash 自动重启一次；滑动窗口内连续失败触发 circuit breaker，LSP health 变为 degraded，后续请求直接走 CLI，避免 restart storm。
- restart 只用于 process/transport/distribution/workspace corruption，不用于 QL 语法或类型错误。
- scratch root、pack root、URI 和 search path 规范化并检查 symlink escape；工作区配置不可由模型自由注入。
- Application close 必须等待 session teardown；强制 kill 后验证完整进程树消失。

## 产物与可观测性

```text
candidates/<candidate-id>/
├── query.ql
├── qlpack.yml
├── lsp/
│   ├── draft-report.json
│   ├── repair-evidence.json
│   └── consistency.json
├── compile.json
└── ...
```

记录但限制：CLI/server version、capabilities digest、pack graph digest、cold/warm、revision count、diagnostics latency、fallback/circuit-breaker reason、CLI/LSP consistency。禁止保存密钥、完整环境变量和无限 stderr/trace。

`codeql_doctor` 增加独立状态：

```text
CodeQL CLI: ready
QL Language Service: ready | degraded (CLI fallback) | unavailable
QL intelligence: diagnostics, definition, hover, completion
```

LSP unavailable 不应把 CodeQL CLI 或数据库能力标成 unavailable。

## 实施 Gate

### L0：Protocol spike 与 capability snapshot（`completed`）

- CodeQL 2.26.1 initialize/capabilities、stdio lifecycle 和四语言 snapshot 已完成；
- definition/hover 四语言均返回实际结果；completion request 四语言均完成，但只有 Java 当前 fixture 返回非空 items，不能据此宣称其余语言 completion 已具备产品价值；
- configuration、workspace folders、watched files 和 visible-files notification 已证明协议可发送；dynamic add/remove 与 pack change 对解析结果的语义影响尚未验收；
- 合法/非法 diagnostics 能区分“空数组”与“未收到”；组合运行中 C/C++ 合法 URI 未在 60 秒内收到首个通知，单 workspace 对照正常；
- L0 属于 discovery，已完成；上述未决事实进入 L0.1，不把 timeout 判为 clean，也不把它提前归因于 CodeQL/C++。

### L0.1：Session/workspace 隔离矩阵（`in_progress`）

在冻结 product session topology 前，只改变一个变量地运行以下矩阵：

1. `--synchronous` 开/关；产品默认候选不应沿用 spike 的 synchronous，除非实测更可靠。
2. initial 四 workspace 与 single workspace + dynamic add；验证 add 后新 pack 的真实 symbol resolution，而不是只记录 notification sent。
3. visible-files 为“全部未来 URI”与“仅当前已打开 URI”；产品实现必须随 didOpen/didClose 更新 active set。
4. C/C++ first/last 与四语言顺序轮换；记录每个 didOpen 到首个 diagnostics 的 cold/warm latency。
5. distribution-only search path、workspace parent search path、逐 pack search path；排除重复 pack discovery 和 search-path layout 影响。
6. watched qlpack/lock 变更前后使用只有新依赖才能解析的 query，证明 server 真正刷新 graph。

输出要求：

- 每个 cell 保存配置、workspace graph、事件时间线、diagnostics 是否收到、stderr tail 和 clean shutdown；
- 将 `test:l0-lsp:snapshot` 与 `test:lsp:conformance` 分开：前者完成发现并可记录负观察，后者才以未达产品要求返回非零；
- completion 使用每门语言专用、预期非空的 token/context；“request completed + 0 items”只算协议完成，不算 symbol intelligence 通过；
- 如果 async + active-only visible set 的 shared session 稳定通过，则保留单 session；否则依据可复现矩阵制定 deterministic sharding rule，并更新 D-017。

本轮 L0.1 实测已落地为 13-cell full snapshot 与独立语义验证 artifact。baseline async + active-only、synchronous 对照、dynamic add、C++ first/cold、C++ last/warm 和三种 search-path 在当前 full run 均通过；all-visible 全量预标记稳定出现未收到合法 diagnostics，qlpack watched update 在 8 秒 full cell 有 timeout、20 秒语义复跑成功。由于 starvation 尚未在固定变量和重复运行下稳定复现，D-017 保持 `proposed`，`SessionRouter` 默认 shared，不提前分片。

### L1：Contracts、Port 与 lifecycle

- 增加 QL draft/intelligence/health contracts 和 `QlLanguageServicePort`；
- Application 注入可关闭资源，`close()` 幂等且真正 dispose；
- fake language service 覆盖 clean/errors/degraded/unsupported/timeout/cancel；
- 保持 package 依赖方向和三个 Pi 聚合工具。

### L2：Headless TypeScript client

- 使用 `vscode-jsonrpc` stream transport；
- 完成 initialize/initialized/configuration、workspace folders/watched files、didOpen/didChange/didClose、publishDiagnostics、shutdown/exit；
- 实现 CodeQL visible-files notification；
- 完成 capabilities router、URI/revision registry、diagnostics stabilizer、circuit breaker 和进程树清理；
- mock server 覆盖拆帧/粘帧、乱序、无 version、重复/晚到 diagnostics、server requests 和 crash。

### L3：Agent draft loop

- `codeql_query action=draft` 和 CLI draft API 使用同一 Application service；
- LSP revisions 与三候选 CLI budget 分离并同时有硬上限；
- definition/hover/completion 形成有界 Repair Evidence；
- CLI admission、consistency check 和 degraded fallback 完成；
- Pi reload、取消、退出恢复不遗留 session 或错误占用预算。

### L4：四语言真实验收

Python、JavaScript/TypeScript、Java/Kotlin、C/C++ 分别验证：

1. 合法 renderer fixture 为 clean；非法 syntax/import/type/member/arity fixture 返回正确 URI、range 和 severity。
2. 可用的 definition/hover/completion 能定位当前 pack 中的真实声明/签名；不支持的能力按 capability negotiation 降级。
3. SessionRouter 按 L0.1 确定的 topology 交替处理四语言各 100 次 draft，无跨 URI、revision、pack 或 session 串线。
4. pack manifest/lock 变化后诊断使用新 graph，不保留陈旧 resolution。
5. kill、timeout、cancel、reload、exit 和 distribution change 后恢复正确且无遗留子进程。
6. LSP degraded/unavailable 时，M3 20-case compile、differential、strict endpoint 和 relocated replay 全部通过。
7. 记录 cold start、warm diagnostics、symbol request、CLI check-only 的 p50/p95；warm LSP 必须显著优于单次 CLI check-only，且不能以牺牲一致性换速度。

### L5：生成成功率验收

- 用真实模型分别跑启用/禁用 LSP 的同一隔离 benchmark；
- 比较 first-admitted-candidate compile rate、三候选 differential success、平均 CLI compile 次数、draft revisions、耗时和 token；
- LSP 版本只有在 compile rate/成本至少一项显著改善且 differential 不下降时完成；
- fake、手写 query、reference query 或只返回 clean diagnostics 均不计入成功率。

## 2026-08-25 L1/L3 实现记录

- 已新增协议无关 `QueryDraftExecutionPort`、`QueryDraftReport` 和 `codeql_query draft` / CLI `query draft`；Core 不导入 JSON-RPC 或 Node child-process 类型。
- 已接入 `CodeqlLspDraftRunner`：使用现有 L0 已验证的 headless `vscode-jsonrpc` transport；每个 Application lazy 启动一个 shared session，初始化四个 stable scratch pack workspace，draft 使用唯一 URI/revision 和 active-document visible-files，生产路径不执行 L0 的 invalid-document 负例探针。
- diagnostics 已转换为文件、1-based 行列、severity、message、source/code；definition、hover、completion 观察有界保留。LSP session 支持 timeout/cancel/close，失败返回 degraded，CLI 仍是权威。
- draft revision 默认 6、输入硬上限 10，计数写入 workflow state；不计入 case 级三候选。已有 `errors/cancelled` report 会阻止同候选进入 CLI，degraded 或无 report 允许 fallback。
- Python 和 JavaScript 真实 Golden 已跑通 draft clean → CLI 1 result/1 flow → fixed 0 → relocated Query Pack replay；非法 QL 已返回真实文件/行/列 diagnostics。
- CodeQL server close 已强化为 process-group 级清理：即使发行版 shell wrapper 先返回 0，也会检查同组 JVM，TERM 等待后必要时 KILL；`cleanShutdown` 只有在 process group 消失后才为真。Application close 会调用 draft adapter close，清理 shared session 和 stable scratch root。L0 snapshot 13/13 clean shutdown，最终 `pgrep` 无残留 Language Server/JVM。
- M3 LSP 仍为 `in_progress`：共享/分片 topology、四语言产品级 draft conformance、故障注入全覆盖和真实模型 LSP A/B 尚未完成。

## 2026-08-26 L0.1 复核边界

- 最新 snapshot 保持 13/13 runner error-free、13/13 clean shutdown，并通过独立 `test:lsp:conformance`；async + active-document visible set 继续作为生产默认基线。
- dynamic workspace add-one-by-one 的四语言场景以及 qlpack watched update 的语义复跑均收到真实 definition/diagnostics 结果，说明 workspace/pack 更新不只是发送了消息；all-visible 控制仍保留为负观察，不提升为产品默认。
- 这些结果证明了当前 adapter 的协议路径和部分符号刷新语义，但尚未完成重复统计、四语言 4×100、crash/restart/timeout/cancel/reload 故障注入，也没有完成真实模型启用/禁用 LSP 的 A/B。因此 shared session 仍只是默认实现，D-017 继续 `proposed`，M3 LSP 整体继续 `in_progress`。

## 2026-08-26 Shared session implementation checkpoint

- `CodeqlLspDraftRunner` 不再为每个 draft 创建/关闭 server；一个 Application 内的 invalid/valid revisions 和跨语言 cases 复用同一 stdio session。
- stable scratch root 内固定创建 Python、JavaScript、Java、C/C++ 四个 pack roots；`didOpen` 文档使用 candidate/revision 隔离 URI，完成后 `didClose` 并清空 active visible set。
- draft 请求串行化，transport/diagnostics starvation 连续失败达到 3 次打开 circuit breaker；单次 LSP 失败只返回 degraded，CLI compile/analyze 仍继续作为最终权威。
- `Application.close()` 现在会关闭 `QueryDraftExecutionPort` 的可选长驻资源；真实 shared-session M3 20-case harness 已通过 `passed:true`，L0 conformance 13/13 通过。
- 这只是 lifecycle/session 基座 checkpoint，不改变 L0.1 和 M3 LSP 整体的 `in_progress` 状态；4×100 压力、故障注入和真实模型 A/B 仍未完成。

## 2026-08-26 Real Pi JS/TS feedback checkpoint

- 真实 `openai-codex/gpt-5.6-luna` 对 `mcp-package-docs` 的 native Pi loop 已完成 probe → clean LSP draft → CLI differential verify → workflow finalize；Source 为对象解构 `package`，Sink 为文件内 `promisify(child_process.exec)` 产生的 `execAsync` 调用。
- 该案例暴露并修复了 JavaScript/TypeScript renderer 的三个真实缺口：对象解构属性不能再默认映射为 `process.*`，文件内 wrapper 不能强制当作模块 import，`flow_mode=taint` 必须路由到 `TaintTracking::Global`。修复后 vulnerable `1 result/1 flow`、fixed `0`，并通过独立 relocated Query Pack replay。
- 这只是产品能力的真实案例证据，不提升 LSP conformance 或 M3 总体状态；真实模型 A/B、故障注入和重复压力验收仍未完成，M3 LSP 保持 `in_progress`。

## 2026-08-27 Real Pi endpoint-feedback checkpoint

- 真实 `openai-codex/gpt-5.6-luna` native Pi 对公开 [GHSA-3q26-f695-pp76](https://github.com/advisories/GHSA-3q26-f695-pp76) 的 `cyanheads/git-mcp-server` 完成第二轮端到端闭环。第一轮真实 CLI 已命中 `1 result/1 flow`，但初始 workflow manifest 把 Source/Sink 近似写成 `logic.ts:108/164`；CodeQL 实际 probe endpoint 为参数绑定 `:49` 与本地 `execAsync(command)` 调用 `:169`，严格语义门禁正确拒绝了该候选。
- 将反馈抽象为通用 Pi guidance：注释、导入、类型注解、`try`/分支/赋值、包装器定义和附近参数行都不能作为 validation endpoint；本地 promisified wrapper 使用实际调用行；probe 返回的端点必须覆盖 validation 与 candidate intent。该改动没有放宽语义门禁，也没有加入项目特例。
- 第二轮 run `run_mtaejpvq_mmqjscv0z7` 以 `1/3` candidate 通过 source/sink probe、clean LSP draft、CLI differential 与 workflow finalize：vulnerable `1 result/1 flow`、fixed `0/0`。产品自身 relocated `query-pack verify` run `run_mtaes5i9_ryh4e0wssw` 同样为 `differential/passed`，compile `5373ms`，vulnerable `1/1`、fixed `0/0`；Pi、CodeQL、LSP 进程清理完成。
- 该真实反馈证明 shared LSP draft 与严格 endpoint admission 可以共同修复模型的近似定位错误；不改变 M3 LSP 的 `in_progress` 状态，LSP A/B、故障注入、重复压力与 dynamic workspace 语义回归仍未完成。

## Definition of Done

1. V2 拥有无 VS Code/Pi runtime 依赖的 headless TypeScript CodeQL Language Service。
2. SessionRouter 使用经 L0.1 证明的 shared/sharded topology 正确服务四语言、多 pack workspace，并可动态更新 pack graph。
3. diagnostics、definition、hover、completion 按真实 capability 可用且输出有界；不支持能力无损降级。
4. draft revision 与 CLI candidate budget 分离，能在进入昂贵验证前修复 QL syntax/type/API 错误。
5. CLI compile/analyze 始终是正式结果的权威事实源，LSP 故障或错误结论不会阻断主链路。
6. URI/revision、乱序通知、cancel、timeout、crash、restart、reload、shutdown 和进程树清理通过故障注入。
7. 四语言真实 LSP conformance 和 M3 20-case 回归通过。
8. 真实模型 A/B 证明生成成功率或成本得到可测量改善，才宣称 LSP 集成完成。

## 官方技术依据

- [CodeQL CLI `execute language-server`](https://docs.github.com/en/code-security/reference/code-scanning/codeql/codeql-cli-manual/execute-language-server)
- [GitHub CodeQL VS Code extension](https://github.com/github/vscode-codeql)
- [Current CodeQL language client implementation](https://github.com/github/vscode-codeql/blob/main/extensions/ql-vscode/src/language-support/language-client.ts)
- [Setting up a CodeQL workspace](https://docs.github.com/en/code-security/how-tos/find-and-fix-code-vulnerabilities/scan-from-vs-code/set-up-codeql-workspace)

## 2026-08-26 Real Pi Java feedback checkpoint

- 真实 `openai-codex/gpt-5.6-luna` native Pi loop 对公开 GHSA-3p24-9x7v-7789 的 Emissary 8.42.0/8.43.0 Java 数据库完成一次失败候选后的产品修复闭环；首次 candidate 的 source/sink probe 与 LSP draft 均 clean，但 CLI 没有 flow，准确暴露 Java 跨对象字段传播缺口。
- 新增 `additional_flow_steps` 有向 `{from,to}` contract、Java fully-qualified `property` matcher，以及带 sanitizer 感知的 parameter bridge；Pi guidance 同步要求 `java.lang.ProcessBuilder` 使用完整 `type`，不再使用 `module` 拆分类型。
- 重跑中 candidate 1 为 0 result，candidate 2 使用两条真实字段/构造器边和 `Executrix.cleanFileEnding` sanitizer 后通过：CLI vulnerable `1 result/1 flow`，fixed `0`，LSP draft clean，workflow 为 differential；独立 relocated Query Pack replay 也通过。
- 这证明了 Java 真实反馈驱动的 renderer/contract 修复和 shared LSP draft 基座可以协同工作；不改变 M3 LSP 的 `in_progress` 状态。四语言 4×100、故障注入、dynamic graph 重复统计以及真实模型 LSP A/B 仍未完成。

## 2026-08-26 Real Pi C/C++ feedback checkpoint

- 真实 `openai-codex/gpt-5.6-luna` native Pi loop 对公开 [GHSA-4927-23jw-rq62](https://github.com/moonlight-stream/moonlight-common-c/security/advisories/GHSA-4927-23jw-rq62) 的 moonlight-common-c vulnerable/fixed 数据库完成 C/C++ 端到端闭环；源码位置为 `src/RtspConnection.c:779`，`serverInfo->rtspSessionUrl` 经 `strcpy` 写入固定缓冲区，fixed 版本使用 `PltSafeStrcpy`。
- candidate 1 的 LSP draft clean 和 CLI compile 通过，但 source 行约束命中条件判断行 `778`，CLI 正确拒绝 `vulnerable=0`；Pi 根据 `QUERY_RESULT_MISMATCH`/`QUERY_CODE_FLOW_MISSING` 反馈提交 candidate 2，在同一 workflow 内通过严格 field property→`strcpy` source argument 的结构化路径。
- candidate 2 的正式结果为 `vulnerable=1 result/1 code flow`、`fixed=0`、`verification_level=differential`，workflow 使用 `2/3` 正式候选后 finalize；LSP draft 同时保持 clean，未把 diagnostics 或普通结果数冒充 code flow。
- native Pi 随后用独立 CLI replay 得到 vulnerable `1`、fixed `0`；再调用产品自身 `query-pack verify` 做 relocated replay，新的 run `run_mta6e2fk_fhboskpl1u` 仍为 `differential passed`。Pi 正常退出后无残留 Language Server、CodeQL 或 query compile 进程。
- 该真实 C/C++ 样本证明 `property` matcher、fortified builtin 归一化、direct/有向结构化 flow 和 shared LSP draft 可协同工作；不改变 M3 LSP 整体 `in_progress`，四语言压力、故障注入、dynamic graph 重复统计和 LSP A/B 仍未完成。

## 2026-08-26 Real Pi Python generalization checkpoint

- 首次真实 native Pi 运行分析 upstream `materialsproject/pymatgen` CVE-2024-23346 时，模型准确定位 `transformation_string` Source，但 Python 普通 call matcher 对无 keyword sink 生成了非法 `and true`，`eval` Sink probe 在 CLI compile 阶段失败；该失败被保留为 renderer 通用边界证据。
- 修复 Python Language Pack：无 `keyword_name` 时省略 keyword predicate，而不是渲染布尔表达式；带 `shell=True` 等 keyword 的既有调用约束保持不变。该修复不针对 pymatgen 或 `eval` 写特例。
- 同一真实项目第二次 native Pi 运行中，Source/Sink probe、clean LSP draft、CLI differential 和 workflow finalize 全部通过：vulnerable `1 result/1 flow`，fixed `0/0`，candidate `1/3`；产品 `query-pack verify` relocated replay run `run_mtaa2g5t_6flald9oou` 仍为 `differential passed`。Pi、CodeQL、LSP 进程清理通过。
- 该案例把 Python 真实模型证据从命令注入扩展到不安全 `eval`/代码执行，并验证了 renderer 的通用 call-sink 修复；不改变 M3 LSP `in_progress`，LSP A/B、故障注入和共享 session 压力验收仍未完成。

## 2026-08-26 Real Pi JavaScript location-resolution checkpoint

- 真实 `openai-codex/gpt-5.6-luna` native Pi 首次分析 `tomas/network` GHSA-vvh2-82c7-ppfg 时，Source/Sink 的宽 matcher 在三平台实现上产生误报：vulnerable/fixed 均为 3 条结果；该候选被 CLI 的 fixed false-positive 门拒绝。
- 该失败定位出 JavaScript/TypeScript renderer 的通用缺口：`file/symbol/line` 约束只在无 `module` 时生效，且 `parameter` matcher 忽略声明文件、行和所属函数；别名导入的 `require("child_process").exec` 不能仅依赖 `moduleImport(...).getAMemberCall(...)` 解析。
- 修复后，同一真实项目重跑以精确 AST 调用位置作为带 location matcher 的锚点，并补齐 parameter declaration constraints；LSP probe/draft clean，CLI vulnerable `1 result/1 flow`、fixed `0`，workflow `differential` finalize，产品 relocated Query Pack replay 通过。
- 该闭环验证了 JS/TS location-aware matcher 的通用修复，但不改变 M3 LSP `in_progress`；LSP A/B、故障注入和共享 session 压力验收仍未完成。

## 2026-08-26 Real Pi TypeScript destructured-source checkpoint

- 真实 `openai-codex/gpt-5.6-luna` native Pi 分析公开 GHSA-3ch2-jxxc-v4xf 时，首轮把 `async ({ port }) =>` 的 `port` 误判为普通 `ParameterNode`，随后又把匿名回调的 callee 名误填为 enclosing `symbol`；probe 真实反馈均为空，未放宽 matcher。
- native guidance 补充了 JavaScript/TypeScript 的 `PropRead` 解构规则、匿名 callback 省略 `symbol` 规则，以及 validation endpoint 必须使用 CodeQL 调用/属性起始行。
- 同一项目重跑后，Pi 自主生成 `PropRead port` Source（`src/index.ts:24`）和匿名 callback 内 `exec` Sink（`:26`）；LSP draft clean，CLI vulnerable `1 result/1 flow`、fixed `0`，workflow `differential` finalize，产品 relocated replay 通过。
- 该案例验证了 guidance、JS/TS renderer 和严格 endpoint 门禁的联合修复；M3 LSP 仍为 `in_progress`，不把单项目成功当作 LSP conformance 或 A/B 完成。

## 2026-08-27 Real Pi typed-destructuring endpoint checkpoint

- 真实 `openai-codex/gpt-5.6-luna` native Pi 首轮分析 `alfonsograziano/node-code-sandbox-mcp` GHSA-5w57-2ccq-8w95 时，`PropRead container_id` 与 `execSync` 已经由真实 probe、LSP draft 和 CLI 找到，但初始 manifest 把 Source 写成类型注解行 `12`，实际 CodeQL endpoint 是解构属性绑定行 `10`；严格语义门禁正确拒绝该候选，未放宽为仅看结果数。
- 将这一反馈抽象为 JS/TS 通用 guidance：typed destructuring 要区分 property-binding、type-annotation 与 enclosing-function 行；probe 返回的 Source/Sink endpoint 必须同步覆盖 validation 与 candidate intent location。构建恢复通过后，同一真实项目第二轮 native Pi 以 `1/3` candidate 完成 probe、clean LSP draft、CLI vulnerable `1 result/1 flow`、fixed `0/0`、workflow finalize。
- 产品自身 relocated `query-pack verify` run `run_mtadl57i_ou9btz9zul` 仍为 `differential passed`，compile `4851ms`，vulnerable/fixed 为 `1/1` 与 `0/0`；Pi、CodeQL、LSP 进程清理完成。该闭环继续证明 LSP draft 是真实修复环节，但 M3 仍为 `in_progress`，LSP A/B、故障注入和重复压力验收未完成。

## 2026-08-26 Real Pi JS/TS repeat checkpoint

- 第 5 次独立 JavaScript/TypeScript Gate D 运行使用 `openai-codex/gpt-5.6-luna` 直接分析 `mcp-package-docs` GHSA-vf9j-h32g-2764；模型提交的 `src/package-docs-server.ts:676` 对象解构 property source 与 `:763` 本地 `execAsync` sink 经真实 LSP draft、CLI compile/analyze 验证。
- native workflow 以 candidate `1/3` 完成 `differential`：vulnerable `1 result/1 flow`，fixed `0/0`；Pi 正常退出且无残留 LSP、CodeQL 或 query compile 进程。
- 随后使用产品自身 `query-pack verify` 做 relocated replay，run `run_mta7iq59_hnprwemi71` 仍为 `passed/differential`，compile `5183ms`，vulnerable analyze `1/1`，fixed `0/0`。至此 JS/TS 真实独立样本达到 `4/5`，满足该 Gate D 子门槛；M3 LSP 仍为 `in_progress`，LSP A/B、故障注入和重复压力验收未完成。
