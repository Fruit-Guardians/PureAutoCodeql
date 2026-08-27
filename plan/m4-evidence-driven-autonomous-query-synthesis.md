# M4：Pi 真实 QL 链路成功

- 状态：`accepted`
- 日期：2026-08-25
- 唯一目标：用户把项目、漏洞信息和 CodeQL 数据库交给 Pi，Pi 最终跑出一条验证通过的 QL Source→Sink 链子。

## 成功是什么

一次成功必须同时满足：

1. 输入只有项目源码、漏洞描述或补丁、对应 CodeQL 数据库；
2. Pi 自己理解漏洞并确定 Source、Sink；
3. Pi 生成的 `.ql` 能通过 CodeQL compile；
4. 查询在 vulnerable 数据库中至少产生一个结果和一条 code flow；
5. code flow 的 Source/Sink 与漏洞描述和源码位置相符；
6. 如果用户提供 fixed 数据库，查询在 fixed 中为 0；
7. 最终 Query Pack 可以脱离模型由 CLI 重新执行。

这七条以外的能力都不能代替“成功跑出 QL 链子”。

## 下一版只做这条链路

```text
项目 + 漏洞 + CodeQL DB
          ↓
Pi 阅读漏洞代码，提出 Source/Sink
          ↓
CodeQL probe 验证 Source/Sink 节点
          ↓
Pi 生成 QL draft
          ↓
LSP 修正语法、import、类型和 CodeQL API
          ↓
CLI compile + database analyze
          ↓
失败则把精确诊断交回 Pi，最多修订 3 个正式候选
          ↓
命中正确 Source→Sink
          ↓
输出可重放 Query Pack
```

## 必须实现

### 1. Pi 能拿到足够上下文

- workflow 输入支持项目根目录、漏洞描述/patch、vulnerable DB 和可选 fixed DB；
- Pi 使用自身文件工具阅读相关源码，不在 Core 再造一套代码理解系统；
- reference query 和 reference intent 不进入 Pi 上下文。

### 2. Source/Sink Probe 真正服务生成

- Pi 提出 Source/Sink 后，`codeql_query probe` 验证对应节点是否存在；
- probe 返回实际文件、行号、节点类型和最小可读摘要；
- probe 不通过时，Pi 先修正 Source/Sink，再写正式 taint query；
- 不把返回 0 的完整 taint query当作 Source/Sink 不存在的证据。

### 3. LSP 直接进入 Draft 修复循环

- `codeql_query` 增加 `draft` action；
- LSP 检查 metadata、语法、import、name resolution 和类型；
- diagnostics 返回文件、行、列、错误信息和相关 definition/completion；
- 只有 LSP 无阻塞错误的 draft 才进入正式 CLI compile；
- LSP 失败时降级到 CLI compile，不能把服务故障当成 QL 错误。

本阶段优先使用“每个活动 Query Pack 一个隔离 session”的简单拓扑。多 workspace 共享、动态分片和资源优化延后，不能阻塞真实 QL 生成。

### 4. 修复反馈必须让 Pi 能继续写

每次失败只返回与下一次修订直接相关的信息：

- compile 阶段和精确位置；
- CodeQL API/import/type 错误；
- Source、Sink 分别是否命中；
- compile 成功但没有 flow 时，返回最小的局部流/节点 probe；
- vulnerable 命中但 fixed 仍命中时，指出 fixed false positive。

不建设复杂诊断知识图谱；只增加能直接提高下一次候选成功率的反馈。

### 5. 三候选预算和最终产物可信

- 同一个漏洞 case 最多三个正式 CLI 候选；
- 修改 timeout、路径或重新 start 不能重置预算；
- 第三个候选失败后进入原子 `budget_exhausted` 终态；
- strict Source/Sink 匹配不能使用 basename 回退；
- analyze 失败不能被记成 fixed=0；
- 成功后输出 `.ql`、`qlpack.yml`、验证结果、SARIF 和 replay 命令。

## 语言顺序

不继续新增语言。使用现有四门语言能力：

1. Python：先把 kohya_ss 等真实项目跑稳定；
2. JavaScript/TypeScript：第二个真实主链路；
3. Java/Kotlin；
4. C/C++。

语言支持不以 renderer compile 通过为准，而以 Pi 从漏洞输入成功跑出真实 QL 链子为准。

## 明确不做

- 不做 semantic variant 和 exploratory query；
- 不做 hard-negative 产品门；
- 不做自动 checkout、构建项目或创建数据库；
- 不新增 Go、C# 等语言；
- 不建设复杂 PreparedEvidence/知识图谱；
- 不优化共享 LSP session 拓扑；
- 不重做 Pi TUI；
- 不接入特定模型 SDK，继续使用 Pi 宿主模型。

这些能力以后只有在真实 QL 链路已经稳定后再讨论。

## 实施顺序

### Gate A：收口现有阻塞缺陷

- case fingerprint/三候选预算；
- strict endpoint；
- metadata preflight；
- 精确 compile diagnostics；
- `budget_exhausted` 终态一致性。

### Gate B：LSP Draft Loop

- 正式 `QueryDraftExecutionPort` 与 `codeql_query draft`；
- `CodeqlLspDraftRunner` 使用无 VS Code runtime 的 headless JSON-RPC client，每个 draft 使用隔离 Query Pack workspace；
- diagnostics 返回 URI 转换后的文件、行、列、severity、message，并保留 definition/hover/completion 观察；
- draft 报告写入 `drafts/<candidate-id>/report.json`，不进入 `state.candidates`，不消耗正式三候选预算；
- draft revision 使用独立预算：默认 6 次，输入硬上限 10 次；耗尽后返回 `QUERY_BUDGET_EXCEEDED`，不改变正式候选预算；
- 已实现 LSP 错误 draft 阻止同候选进入 CLI，LSP `degraded` 时允许 CLI fallback；
- 隔离 session 生命周期、取消、超时和关闭；
- LSP 故障时 CLI fallback。

### Gate C：Pi 真实闭环

- workflow contract 已支持可选 `project_root`，Pi guidance 已要求读取项目源码、漏洞描述/patch 和数据库后设置它；
- probe → draft → verify → repair → finalize 已接入 Application、Pi tool 和 CLI；
- 真实 Python Golden 已验证：invalid draft 返回 8 条带文件/行/列的 LSP diagnostics，修正后 draft clean，CLI 为 1 result/1 flow、fixed 0，Query Pack replay 通过；
- Pi reload/退出恢复后不丢预算和候选；
- 成功 Query Pack 可 relocation replay。

### Gate D：真实模型验收

API/key 到位后执行，不执行就不能宣布完成。

- Python 真实项目至少 5 次独立运行，至少 4/5 成功；
- JavaScript/TypeScript 真实项目至少 5 次独立运行，至少 4/5 成功；
- Java/Kotlin、C/C++ 各至少完成一个真实端到端成功 case；
- 每次输入不包含 reference query/intent；
- 每次最多三个正式候选，不允许人工修改后计为成功。

## M4 完成定义

M4 完成只有一句话：

> 用户把真实项目、漏洞信息和 CodeQL 数据库交给 Pi 后，Pi 能稳定生成并验证一条正确的 QL Source→Sink 链子，并交付可重放 Query Pack。

## 2026-08-26 Real Pi JavaScript location-resolution checkpoint

- 继续使用 `openai-codex/gpt-5.6-luna` 原生 Pi Agent Loop 分析 `tomas/network` 的 GHSA-vvh2-82c7-ppfg；首轮候选暴露 JS/TS location-aware matcher 缺口，跨 `lib/linux.js`、`lib/darwin.js`、`lib/win32.js` 产生 vulnerable/fixed 各 3 条结果，未计为成功。
- 产品修复没有加入项目特例：带 `file/symbol/line` 的 call/function/constructor matcher 统一使用具体 AST 调用位置，`parameter` matcher 约束真实声明位置和所属函数，并兼容局部别名导入。
- 第二次真实 native run 在单 workflow、1/3 formal candidate 下通过 clean LSP draft、CLI vulnerable `1 result/1 flow`、fixed `0` 和 differential finalize；产品自身 relocated replay 也通过，Pi/CodeQL/LSP 进程清理完成。
- 该案例将 JS/TS 真实成功样本扩展到跨平台同名 API 与别名导入场景；M4 仍为 `in_progress`，整体 Gate D 和 LSP A/B 尚未完成。

## 2026-08-26 Real Pi TypeScript destructured-source checkpoint

- 对公开 GHSA-3ch2-jxxc-v4xf 的真实项目 `@akoskm/create-mcp-server-stdio`，首次 native Pi 回合因把解构 `port` 当 `ParameterNode`、把匿名回调误配 `symbol` 而未通过 probe；该回合的重复失败被保留为真实模型反馈，不计为成功。
- 在不修改验证门禁的前提下，补充 native Pi 的 JS/TS matcher guidance：解构值用 `PropRead` property matcher，`symbol` 只表示 enclosing function，匿名 callback 省略，validation 使用真实 endpoint 起始行。
- 第三次 native run 以 1/3 formal candidate 完成 clean LSP draft、CLI differential（vulnerable `1 result/1 flow`、fixed `0`）和 workflow finalize；产品 `query-pack verify` relocated run `run_mtacrwar_8vt50qt663` 同样通过。
- 这是真实 TS 解构参数→模板字符串→别名 `exec` 的端到端成功样本；M4 仍为 `in_progress`，整体稳定性、跨项目统计和 LSP A/B 尚未完成。

## 2026-08-27 Real Pi typed-destructuring endpoint checkpoint

- 对公开 GHSA-5w57-2ccq-8w95 的真实项目 `alfonsograziano/node-code-sandbox-mcp`，首轮 native Pi 已找到 `container_id`→`execSync` 的真实 `1 result/1 flow`，但将 typed destructuring 的类型注解行当成 Source 端点，严格语义校验拒绝该候选。
- 新增通用 JS/TS guidance，要求区分 property-binding、type-annotation 和 enclosing-function 行，并在 probe 后用 CodeQL 返回的端点同步修正 validation 与 candidate intent；没有修改验证门禁或加入项目特例。
- 第二轮 native Pi 以 `1/3` candidate 完成 probe、clean LSP draft、CLI differential 和 finalize：vulnerable `1 result/1 flow`、fixed `0/0`；产品 relocated replay `run_mtadl57i_ou9btz9zul` 同样 `differential passed`，Pi/CodeQL/LSP 无残留。该真实项目继续作为 M4 通用性成功样本，但 M4 仍为 `in_progress`。

## 2026-08-27 Real Pi endpoint-feedback checkpoint

- 对公开 [GHSA-3q26-f695-pp76](https://github.com/advisories/GHSA-3q26-f695-pp76) 的真实项目 `cyanheads/git-mcp-server`，首轮 native Pi 的 CLI 已经找到真实 command-injection flow，但 Source/Sink manifest 仍保留近似的 `:108/:164` 行号；观察到的 CodeQL endpoint 是 `src/mcp-server/tools/gitAdd/logic.ts:49` 的 `input` 参数和 `:169` 的本地 `execAsync(command)` 调用，因此严格语义校验拒绝 finalize。
- 该失败促成通用 guidance 修复：workflow start 之前必须完成真实语法端点定位；不能把 JSDoc、import、type-only annotation、try/branch/assignment、wrapper definition 或 nearby argument 当端点；本地包装器要使用实际 invocation；probe endpoint 必须回写 validation 与 candidate intent。没有写项目特例，也没有降低验证要求。
- 第二轮 native Pi run `run_mtaejpvq_mmqjscv0z7` 以 `1/3` candidate 完成 probe、clean LSP draft、CLI vulnerable/fixed differential 和 finalize：`1 result/1 flow` 对 `0/0`。产品 `query-pack verify` relocated run `run_mtaes5i9_ryh4e0wssw` 通过，Pi/CodeQL/LSP 无残留。
- 该样本继续作为跨项目通用性证据；M4 仍为 `in_progress`，尚缺整体 Gate D 聚合收口、真实模型 LSP A/B、故障注入和重复压力验收。

真实模型 Gate D 未通过前，只能说基础设施或确定性测试完成，不能说 M4 完成。

## 当前实现边界（2026-08-25）

已完成 LSP draft 基座和确定性 Python 闭环；M4 仍未完成。尚未完成真实模型 Gate D、Pi 从自然语言源码自主推断 Source/Sink 的统计验收，以及四语言真实模型成功率验收。LSP draft 不是 CLI 权威验收，任何 `clean` 结果都仍必须经过 CodeQL CLI compile/analyze。

## 变更记录

- 2026-08-25：实现 `QueryDraftExecutionPort`、`codeql_query draft` 和 CLI `query draft`；draft 使用隔离 CodeQL Language Server session，持久化 diagnostics/definition/hover/completion 观察，不计入三候选预算，并采用默认 6、硬上限 10 的独立 draft revision budget。正式 verify 对已有 LSP error/cancelled report 执行输入闸门，degraded report 保留 CLI fallback。真实 Python Golden 已验证 invalid→clean draft、probe、CLI vulnerable/fixed 差分和 relocated Query Pack replay；M4 保持未完成。
- 2026-08-25：补齐正式候选 outcome contract：每次 `verify` 返回并持久化 compact `case_summary`、`terminal_reason` 和剩余候选预算；第三个失败候选原子地进入 `budget_exhausted`，Pi 不再收到继续修订的误导。修复真实 Golden 的 project-root staging 后，Python 与 JavaScript command-injection 均通过 probe、invalid/clean LSP draft、CLI vulnerable `1 result/1 flow`、fixed `0` 和 relocated Query Pack replay；V2 `lint` 与全量 83 tests 通过。M4 仍未完成，真实模型 Gate D 尚未执行。

## 2026-08-26 实现与验收边界

- Core 在候选进入 CodeQL 前校验候选语言必须与 workflow Language Pack 一致；compile repair brief 改为按语言给出结构化 intent 修复提示，避免把 Python renderer 假设泄漏给 JavaScript、Java 或 C/C++。
- Pi guidance 的顺序已固定为：读取源码/漏洞 → 先确定并填充严格 Source/Sink 文件与行信息 → 启动唯一 workflow → probe → LSP draft → 最多三个 CLI candidate。这样 user-provided + fixed database 的 strict semantic admission 不会因为工具顺序被自身阻塞。
- 新增 `test/m4-golden-real.mjs` 与 `test:m4-golden-real`：它通过显式外部结构化模型 wrapper、真实 probe/LSP draft/CLI verify/Query Pack replay，记录每次模型 metadata、usage、feedback 和三候选终态；输入不包含 reference query/intent，raw `ql_text` 不计入。未设置 `PURE_AUTO_CODEQL_M4_GENERATOR` 时明确返回 blocked，不能伪造 counted success。
- 本地确定性 wrapper smoke 的 5/5 仅证明 evaluator、候选契约和真实 CodeQL 闭环可运行，标记为 diagnostic，不计入 Gate D。当前环境没有获准的真实模型 wrapper/API key；`npm run test:m2-golden-real` 仍为 blocked，因此 M4、真实模型 Source/Sink 自主推断和 Gate D 4/5 门槛继续保持未完成。
- 真实 deterministic M3 Golden 的 20 个 case 已在分段运行中全部通过；另以 `M3_GOLDEN_SKIP_FIXED=true` 验证 fixed 缺失时为 `not_run`/`QUERY_DIFFERENTIAL_NOT_RUN` 且仍可 replay，证明 fixed database 是可选增强输入而非主链路硬依赖。当前 V2 `lint`、全量 Vitest 为 17 files/88 tests，LSP conformance 通过。
- M4 evaluator 现在向外部 wrapper 提供 deterministic、有界的 vulnerable source context（按语言筛选、排除构建目录、单文件/总字节上限），并通过 `m4-pi-host-wrapper.mjs` 复用 Pi CLI 的 JSONL 输出，不引入特定模型 SDK。wrapper 只返回结构化 intent 和 metadata；宿主 provider 环境经过显式白名单传递。
- 当前环境中 Anthropic provider 返回 403，openai-codex provider 返回 WebSocket transport failure；这些请求没有模型输出，未进入 counted runs，不能改变 Gate D 状态。待可用的宿主 provider 恢复后，使用 5 次独立运行、最多 3 个正式候选重新执行 Gate D。
- user-provided case 的 strict Source/Sink 文件/行要求已与 fixed database 解耦：无 fixed 仍必须在 workflow start 前完成 Source/Sink 定位；fixed 缺失只产生 `QUERY_DIFFERENTIAL_NOT_RUN` warning，并将 verification level 降为 `reproduced`，不降低语义验真强度。
- M4 evaluator 对可修复的 probe input error 会记录 compact feedback 并进入下一轮，不再因单次非法 matcher 直接中止 run；Node 26 的 wrapper stdin 读取已改为异步消费 `process.stdin`。新增 `test/m4-diagnostic-wrapper.mjs` 仅用于诊断：Python command-injection fixture 在 `M4_GOLDEN_SKIP_FIXED=true` 下 5/5 完成真实 probe、LSP clean draft、CLI vulnerable `1 result/1 flow`、`fixed=not_run` 和 relocated Query Pack replay；报告明确为 `diagnostic`、`counted_runs=0`，不计入 Gate D。
- `test/m4-diagnostic-repair-wrapper.mjs` 进一步验证了反馈闭环：第 1 轮提交 schema-valid 但缺少 Python call matcher module/member 的 intent，收到 `CAPABILITY_MISMATCH` 后第 2 轮修复并成功完成 probe、draft、CLI 和 replay；该 run 仍明确为 diagnostic，不计入真实模型成功率。
- 真实 Pi RPC 诊断发现并修复了 host 默认把 CodeQL trusted workspace 固定为仓库 cwd 的问题：用户提供的 project/database 可以位于仓库外，workflow start 会在未配置静态 workspace root 时绑定本次明确提供的 `project_root`/database roots；显式 CLI/test `workspaceRoot` 仍不可被 workflow payload 扩大。`npm run test:m4-pi-e2e` 已通过真实 CodeQL，实际 Pi tool chain 完成 inspect、start、probe、draft、verify、finalize 和 relocated Query Pack replay。
- M4 Pi host wrapper 不再使用 `--no-extensions`，避免禁掉宿主 provider 注册；显式设置 `PI_CODING_AGENT_DIR` 后已实际连通 `commandcode` provider，但当前服务返回 `insufficient credits`，没有模型输出，因此仍是 blocked diagnostic、未进入 counted runs。wrapper 保留 `--no-tools`，不会给模型额外工具或引入模型 SDK。
- `test/m4-diagnostic-cli-repair-wrapper.mjs` 验证了正式 CLI 反馈：第 1 个候选 probe/draft 均通过，但真实 CLI 返回 `QUERY_RESULT_MISMATCH`、`QUERY_CODE_FLOW_MISSING` 和 `QUERY_EMPTY_RESULT`；第 2 个候选依据反馈成功命中 vulnerable `1 result/1 flow`、fixed `0`，并完成 replay。该 run 消耗 2/3 正式候选，仍明确不计 Gate D。
- 2026-08-26：使用 piagent 内置 OpenAI channel `openai-codex/gpt-5.6-luna` 完成真实 Python Gate D：5 次 counted 独立运行成功 4/5，达到门槛；每次成功均包含模型结构化 Source/Sink、真实 probe、LSP draft clean、CLI vulnerable `1 result/1 flow`、fixed `0` 和 relocated Query Pack replay。第 3 次在 3 个模型修订轮次后仍未命中 Source，作为失败样本保留。首次直接执行 `.mjs` 暴露 `EACCES`，已补 shebang/可执行权限；piagent 的无关 commandcode extension discovery 失败后，新增 allowlisted `PURE_AUTO_CODEQL_M4_PI_NO_EXTENSIONS`，内置 OpenAI provider 可隔离运行。M4 仍需完成 JavaScript/TypeScript 5-run 4/5 及 Java/Kotlin、C/C++ 各一个真实端到端 case，不能据此宣称整体完成。
- 2026-08-26：真实 OpenAI native Pi loop 对 Emissary GHSA-3p24-9x7v-7789 完成 Java 反馈闭环。首个 candidate 在 LSP clean 后 CLI 为 `0 result/0 flow`；产品新增 `additional_flow_steps` 有向边、Java `property` matcher 和 sanitizer-aware parameter bridge。第二个 candidate 由模型根据 CLI feedback 修复后 vulnerable `1 result/1 flow`、fixed `0`，workflow differential finalize；独立 relocated Query Pack replay 通过。该成功样本证明 Java/Kotlin 真实 case 已具备端到端能力，但 Gate D 总体仍需 JS/TS 统计门槛与 C/C++ 真实 case。
- 2026-08-26：继续使用 `openai-codex/gpt-5.6-luna` 直接分析公开 GHSA-4927-23jw-rq62 的真实 C/C++ 项目 moonlight-common-c。native Pi candidate 1 因 source 行约束落在条件判断行而被 CLI 拒绝；candidate 2 根据真实失败反馈修复为 field property 到 `strcpy` source argument 的结构化有向 flow，在同一 workflow 内通过 LSP draft、CLI compile/analyze 差分和 finalize：vulnerable `1 result/1 flow`、fixed `0`、`differential`，消耗 `2/3` 正式候选。独立 raw CLI replay 和产品自身 `query-pack verify` relocated replay 均为 `1/0` 通过；交付 pack 位于 `/tmp/pure-auto-codeql-moonlight-tmp/native-runs-v5/run_mta602pn_zwy58o761e/query-pack`。这完成了 Gate D 对 C/C++ 的单个真实端到端成功样本，但 M4 仍未完成：JS/TS 5-run 4/5 统计、LSP A/B 和其余整体门槛仍需继续执行。
- 2026-08-26：完成 JavaScript/TypeScript Gate D 第 5 次独立 native Pi 运行，仍使用 `openai-codex/gpt-5.6-luna` 分析 `mcp-package-docs` GHSA-vf9j-h32g-2764。candidate `1/3` 经过 clean LSP draft 后在 CLI 得到 vulnerable `1 result/1 flow`、fixed `0/0`，workflow `differential`；产品自身 relocated `query-pack verify` run `run_mta7iq59_hnprwemi71` 同样通过。JS/TS 真实独立样本现为 `4/5`，达到子门槛；本次 Pi 退出后无残留进程。M4 仍保持 `in_progress`，整体 LSP A/B、故障注入及总体验收尚未完成。
- 2026-08-26：真实 OpenAI native Pi 首次分析 `materialsproject/pymatgen` CVE-2024-23346 暴露 Python 无 keyword call sink 的 renderer 缺口：生成的 `and true` 使 `eval` Sink probe 编译失败。修复为无 keyword 时省略约束后，同一真实项目第二次运行完成 probe、LSP draft、CLI differential 和 finalize：vulnerable `1 result/1 flow`、fixed `0/0`、candidate `1/3`；产品 relocated replay `run_mtaa2g5t_6flald9oou` 通过。该真实案例扩展了 Python 从命令注入到不安全 eval 的通用性证据；M4 仍未完成 LSP A/B、故障注入和整体稳定性验收。

## 2026-08-27 真实 Native Pi 持续迭代

- 使用 `openai-codex/gpt-5.6-luna` 分析真实 Moonlight C/C++ CVE-2023-42800。首个候选经 LSP draft 后由 CLI 判定 `0 result/0 flow`；Pi 根据 probe 与 CLI 反馈，在同一有效 workflow 中补充明确的 `property -> strcpy call_argument` 有向边，第二候选通过 vulnerable `1 result/1 flow`、fixed `0/0`，正式预算 `2/3`，workflow finalized。该过程暴露了 validation semantic expectation 与完整 intent matcher 的字段边界不清，已补充通用 Pi guidance；M4/M3 LSP 仍保持 `in_progress`。
- 使用同一真实 TypeScript 漏洞项目 `@akoskm/create-mcp-server-stdio` 重跑时，模型先错误冻结 JavaScript 不支持的 `call_argument` sink，旧流程会在后续阶段不可恢复地拒绝候选。Core 现于 workflow start 预检 validation Source/Sink kind 与 Language Pack capability，提前返回可修复 `CAPABILITY_MISMATCH`；Pi guidance 同时明确 JavaScript/TypeScript、Java/Kotlin 不支持 `call_argument`，并规定 schema version 必须精确为 `v2.contracts/1`。更新构建后的 native run 以 `1/3` candidate 通过真实 probe、LSP draft、CLI vulnerable `1 result/1 flow`、fixed `0/0` 和 finalize。
- 使用真实 TypeScript `cyanheads/git-mcp-server` GHSA-3q26-f695-pp76 验证本地 promisified `execAsync` wrapper：native Pi 自主选择本地调用 endpoint，LSP draft clean，CLI vulnerable `1 result/1 flow`、fixed `0/0`，`1/3` candidate finalize，Pi/CodeQL/LSP 无残留。该 run 没有加入项目特例，继续作为跨项目 wrapper 通用性证据；真实模型 LSP A/B、故障注入、重复压力和整体 Gate D 仍未完成。

- 使用真实 Vim C/C++ wildcard expansion case 重跑 v9/v10，验证新增 `array_element` 语义：`array_index` 保持表示 `ArrayExpr.getArrayOffset()` 的下标表达式，`array_element` 表示 `pat[i]`/`buffer[i]` 的整体数组元素值。探针可命中实际数组/执行器节点，candidate QL 也能 compile，但 frozen `src/os_unix.c:7295` 到 `:7350` 在 vulnerable DB 中仍为 `0 result/0 flow`；v9 首个候选因 endpoint kind 漂移被修订后仍失败，v10 使用冻结 file/line 完成 2/3 CLI 候选后进入未 finalize 的 active 状态。该负样本没有被宣称为 C++ 支持成功，提示 C++ 数组内容跨字符访问和 wrapper sink 仍需真实项目验证。
- v9/v10 失败进一步促成通用 endpoint 守卫：候选 intent 中出现的 source/sink file/line 必须与 workflow 启动时冻结的 validation 位置一致；中间 probe 位置只能作为 `additional_flow_steps`。该守卫在 CLI 前拒绝 endpoint 漂移，避免把同类但不同语义节点消耗为正式候选。
- GitPython Python 真实回归 v18 跑满 `3/3` candidate 后 `budget_exhausted`，暴露模型生成的 `join -> shlex.split -> clone` 链只覆盖到中间 prefix、没有落到 frozen `safer_popen` sink。补充通用 Python guidance：嵌套表达式优先使用 probe 确认的最短 directed edge，不凭空增加 `call -> call`，任何 additional-flow chain 必须完整抵达 frozen sink。v19 随后以 `1/3` candidate 通过真实 probe、clean LSP draft、CLI vulnerable `1 result/1 flow`、fixed `0/0` 和 finalize。
- 当前新增的 endpoint 守卫与 Python chain guidance 均已通过 `npm run build`；Akoskm TypeScript v6 也在同一构建上以 `1/3` candidate 完成 `1/1` 到 `0/0` differential finalize。每次 native Pi 收尾后检查无当前 run 的 Pi/CodeQL/LSP 残留。M4/M3 LSP 仍为 `in_progress`，真实模型 LSP A/B、故障注入、重复压力与整体稳定性门槛尚未完成。
- Emissary Java v4 真实 native Pi run 使用实际 `worktrees/vulnerable` 源码根完成端到端验证：第 1 候选 vulnerable 有 flow 但 fixed 仍命中，准确返回 `QUERY_FIXED_FALSE_POSITIVE`；第 2 候选按反馈补齐 setter→field→`ProcessBuilder` 的有向边和 sanitizer 后通过 vulnerable `1 result/1 flow`、fixed `0/0`，消耗 `2/3` 并 finalize。该 run 证明 fixed-side differential 修订、Java property/constructor 语义和非标准 worktree 目录均可工作；收尾后无 Pi/CodeQL/LSP 残留。M4/M3 LSP 仍未完成整体 Gate D、A/B 和故障注入验收。

- Moonlight C/C++ v7/v8/v9/v10 继续使用同一真实 vulnerable/fixed 数据库做最小变量回归。v7 在 whole-call `call` 冻结下 3/3 候选均为 `0 result/0 flow`；v8 改用严格 `call_argument(index=1)` 后，第 3 候选依靠 probe-confirmed `property -> call_argument` additional edge 完成 `1/1 -> 0/0` differential。该对照确认 C/C++ field read 到 call argument 的全局 flow 在真实数据库中可能需要显式边界，且不能把 probe 命中当成端到端可达。
- 根据上述真实对照，C/C++ renderer 保留 argument node 的语义选择、将稳定 file/line 约束锚定到 enclosing `FunctionCall`；workflow repair brief 在 `probe passed + QUERY_CODE_FLOW_MISSING` 时提示仅补充已探明的 directed edge。新构建后的 v10 以 `2/3` 候选完成同样的 `1 result/1 flow -> 0/0` differential，证明该反馈已由 native Pi 自动消费；v9 作为修复前/模型未采纳反馈的负样本保留，未计为成功。
- GitPython Python v20 在新构建上完成真实回归：candidate 1 CLI 0 flow，candidate 2 根据修复反馈补齐长 wrapper/variadic 链，`1 result/1 flow -> fixed 0/0` differential，正式预算 `2/3`；probe、LSP draft、CLI 和 finalize 全部通过，收尾无当前 run 的 Pi/CodeQL/LSP 残留。该跨语言回归未修改 Python renderer，说明 C/C++ 修复未破坏 Python 复杂链路，但一次 feedback repair 仍是常态。
- 当前仍不能宣称 M4 或 LSP 产品级验收完成：C/C++ 数组/指针更多变体、四语言真实模型统计、LSP A/B、workspace semantic update、故障注入、重复压力和整体 Gate D 尚未闭合；上述 native runs 仅更新真实证据，不改变 `in_progress` 状态。
- 新构建后的 `npm run test:lsp:conformance` 重新执行 L0 snapshot + conformance：13 个场景、0 个 runner error、13/13 clean shutdown，diagnostics/definition/hover/completion 能力均在 13 个场景中被观测到；该结果确认 LSP 基座回归通过，但不替代 dynamic workspace/qlpack semantic update 的产品级证明，也不改变 M3/M4 的 `in_progress` 状态。
- 继续用新构建运行真实 `node-code-sandbox-mcp` typed-destructuring JavaScript/TypeScript case：native `openai-codex/gpt-5.6-luna` 在 `1/3` formal candidate 内完成 `container_id` property -> `execSync` whole-call 的 probe、clean LSP draft、CLI vulnerable `1 result/1 flow`、fixed `0/0` 和 differential finalize；该回归未修改项目源码或增加项目测试文件，收尾无 Pi/CodeQL/LSP 残留。它确认 endpoint capability 预检和 typed-destructuring guidance 在新构建上保持跨项目有效，但 M4/M3 LSP 仍未完成整体验收。
