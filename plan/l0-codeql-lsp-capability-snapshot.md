# L0/L0.1 CodeQL Language Server protocol snapshot

- 日期：2026-08-25
- 状态：L0 discovery `completed`；L0.1 compatibility isolation `in_progress`
- CodeQL CLI：2.26.1
- Client：headless Node/TypeScript，`vscode-jsonrpc` stdio transport + `vscode-languageserver-protocol`
- Full matrix artifact：[l0-codeql-lsp-capability-snapshot.json](./l0-codeql-lsp-capability-snapshot.json)
- Semantic verification artifact：[l0-codeql-lsp-semantic-verification.json](./l0-codeql-lsp-semantic-verification.json)

## 实现增强

本轮把 L0 spike 提升为可复用的 L0.1 实验基座：

- `--synchronous` 与 async 由同一 runner 控制；`--common-caches` 只用于显式 cold/warm cell。
- visible-files 支持 all、active-document 和 explicit；active-only 会在 didOpen、invalid revision 和 didClose 后更新集合。
- workspace folders 支持 initial、batch dynamic 和 one-by-one dynamic；`workspace/workspaceFolders` 返回当前 graph，而不是固定返回 initialize 快照。
- 每次 diagnostics 等待都保留 `received: false` 的 timeout 负结果，并在 quiet window 后取最后一条事件，避免把异步初始错误当成最终状态。
- definition 保存真实 URI/range，hover 保存有界文本，completion 保存有界 labels；因此“request 完成”和“symbol intelligence 有效”分开可见。
- 时间线记录 initialize/initialized、configuration、workspace add/remove、watched files、visible files、didOpen/didChange/didClose、server requests、publishDiagnostics、shutdown/exit。
- `SessionRouter` 默认只计算 shared deterministic route；pack-graph 分片是显式选项，尚未由一次 timeout 自动触发。

## Full L0.1 矩阵观察

受控运行使用 `CODEQL_L0_INIT_TIMEOUT_MS=20000 CODEQL_L0_DIAGNOSTICS_TIMEOUT_MS=8000`，共 13 个独立 server cell；13/13 clean shutdown，runner errors 为 0。

| cell | 变量 | 合法 diagnostics 通知 | definition/hover/completion | 观察 |
| --- | --- | ---: | --- | --- |
| baseline | async + active-only + initial multi-workspace | 4/4 | 4/4/4，completion 4/6/6/4 items | shared baseline clean |
| synchronous control | `--synchronous` + active-only | 4/4 | 4/4/4 | 与 async baseline 同样 clean |
| all-visible control | initialize 前发送全部未来 URI | 0/4 | 请求仍可完成，但不能判 clean | 证明 visible set 不能提前写死 |
| dynamic add | one-by-one dynamic add，四语言 | 4/4 | 4/4/4 | 当前 full run clean；需要重复运行确认稳定性 |
| C++ first/cold | C++ first + isolated common cache | 4/4 | 4/4/4 | 当前 cold cell clean，记录 latency 与后续 warm 对照 |
| C++ last/warm | C++ last + reuse same cache | 4/4 | 4/4/4 | warm/order 对照 clean |
| search-path distribution-only | 仅 distribution root | 4/4 | 4/4/4 | clean |
| search-path workspace-parent | golden parent + distribution | 4/4 | 4/4/4 | clean |
| search-path pack-roots | 各 pack root + distribution | 4/4 | 4/4/4 | clean |

四语言 baseline 使用各自有效的 `TaintTracking::` completion context；本轮真实返回 Python 4、JavaScript 6、Java 6、C/C++ 4 个 items。这个结果只对该 fixture/context 成立，不能把任意位置的空 completion 当成产品能力。

## 语义 workspace/pack graph 对照

语义 cell 使用独立临时 qlpack，另存于 `l0-codeql-lsp-semantic-verification.json`，诊断等待窗口为 20 秒。四个 cell 均 clean shutdown：

1. workspace add：未 add 时动态 pack 的 `import python` 得到 17 个 unresolved diagnostics，definition 为空；逐个发送 `didChangeWorkspaceFolders` 后，合法文档收到空 diagnostics，definition 指向真实 `python-all/.../DataFlow.qll`。
2. qlpack update：初始 manifest 只有 `codeql/python-all` 时，`import javascript` 得到 unresolved diagnostics，definition 为空；修改 manifest 为 `codeql/javascript-all` 并发送 `workspace/didChangeWatchedFiles` 后，合法文档收到空 diagnostics，definition 指向真实 `javascript-all/2.8.1/javascript.qll`。

这两项已经证明服务器确实重新解析了 workspace/pack graph，而不只是客户端把消息写进了 stdio。full matrix 的 8 秒 cell 中 qlpack watched update 曾出现未收到通知的负观察；20 秒语义复跑成功，因此仍需把稳定窗口和重复次数纳入后续 conformance。

## Gate 分离

- `npm run test:l0-lsp:snapshot`：记录所有 cell，包括 timeout、空 diagnostics 和非空 diagnostics，发现阶段不因负结果失败。
- `npm run test:lsp:conformance`：在当前 snapshot 上检查产品要求；未满足要求返回非零。以 baseline + workspace add + qlpack update 的 5-cell 受控 gate 运行时，conformance `passed`。
- `npm run test:l0-lsp`：兼容别名，等价于 snapshot，不再把 discovery 结果误当产品验收。

## 当前决策边界

async + active-only + initial workspace 已具备可用 shared baseline；dynamic add、C++ first/cold、C++ last/warm 和三种 search-path 也在当前 full run clean。但 all-visible 的全量预标记稳定表现为未收到合法首个 diagnostics；qlpack watched update 在 8 秒 full cell 仍有未收到通知、20 秒语义复跑成功。单次 full run 还不足以冻结 topology，必须继续重复同一 pack graph 与 cache 条件。

因此 D-017 继续保持 `proposed`：`SessionRouter` 默认 shared，不能因为单次 timeout 自动切 shard。下一步应在固定 active visible 生命周期下，以 20/60 秒双窗口重复 dynamic add、C++ first/last cold/warm，并固定同一 pack graph 做多轮统计；确认 starvation 后再设计 deterministic pack-graph sharding。

L0 仍不是产品级 LSP 验收完成。Contracts、Application lifecycle、circuit breaker、draft revision loop、四语言长期压力和真实模型启用/禁用 LSP A/B 仍属于后续 M3 阶段。
