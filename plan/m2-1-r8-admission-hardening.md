# M2.1 R8：Case Admission 与验收语义收口

- 状态：`pending`
- 日期：2026-08-24
- 所属里程碑：M2.1 Python 验收可信化
- 定位：不再作为下一版产品主线；直接影响 QL 生成闭环的项目并入 M3 Gate G0

## 一句话目标

让“同一 case 最多三个候选、第三次失败立即停止、strict differential 必须精确命中预期 Source/Sink”成为不可由 Pi 输入绕过的 Core 不变量。

## 复核结论

2026-08-24 对 R1-R7 实现进行了代码复核、现有回归和最小反例验证：

- `npm run check`：14 个测试文件、65 tests passed，类型、依赖方向和五包 dry-run pack 全部通过。
- `npm run test:integration`：18 passed。
- `npm run test:e2e`：Pi RPC E2E 通过。
- V1 非真实回归：142 passed、2 skipped、4 deselected；V1 真实 CodeQL Golden：3 passed。
- 已有真实 kohya_ss 候选的 CodeQL 1 result/1 flow、fixed 0 与 relocated Query Pack replay 证据继续有效。
- 但是现有测试没有覆盖下面的 admission 反例，因此不能据此宣称 R1-R7 全部验收通过。

已确认的反例：

1. 同一漏洞和数据库只修改 `timeout_ms`，`case_fingerprint` 即从 `6952fb22f9f9cd19` 变为 `b063935f856e5c90`，Core 创建新 run 并重新开放三候选预算。
2. 第三个失败候选持久化后，run/case 已为 `budget_exhausted`，但当轮 `codeql_query` 响应仍返回 `repair_brief.next_action=revise_candidate`，且响应不包含 `case_summary`。
3. strict Spec 期望 `src/app.py:5/6`，SARIF 只报告 `app.py:5/6` 时仍被 basename fallback 判为通过。
4. raw QL 仅在普通单行注释中写 `@kind path-problem @id ...`，metadata preflight 仍会放行并启动 CodeQL 进程。
5. `query compile --format=json` 的输出没有被解析为位置化诊断；Repair Brief 的 root cause 仍主要是通用错误码和整段 stdout/stderr。

## 范围与顺序

R8 保留为 M3 的支持性收口，不再单独占用一个产品迭代；不增加语言、不建库、不接模型 API，也不修改 V1。

执行顺序固定为：

1. trusted case admission 与累计 ledger；
2. 原子化 verify outcome 与终态停止信号；
3. strict semantic admission；
4. Pi structured-only 与 metadata/compile diagnostics；
5. 对抗回归、真实 kohya replay 和计划状态复核。

## Gate R8.1：Trusted Case Admission

### 设计

1. `case_fingerprint` 必须在数据库 inspect 之后生成，只使用 Core 取得的 canonical path/database fingerprint，不信任 Spec 中可选的 `canonical_path`、`fingerprint`、`language` 或 `codeql_version`。
2. 将 case identity 与运行策略分离。`timeout_ms`、`max_rounds`、validation thresholds、provenance 文本、平台和创建时间不得创建新 case 或重置预算。
3. case identity 使用不可变漏洞证据：优先使用 patch/content digest；没有 patch 时使用经 Core 持久化的 intake digest，并结合语言、CWE、vulnerable/fixed database fingerprint 与精确 Source/Sink locus。
4. 首次 admission 由 Core 铸造 opaque `case_id`；Pi Extension 只复用该 id，不允许模型通过再次提交完整 Spec 自动创建新 attempt。
5. 对同一 case 的新 attempt 必须是显式 Application action，并携带用户批准事件；不能由 `workflow start`、修改 `spec_id` 或调整策略隐式触发。
6. case ledger 在 failed/cancelled/restart 后继续累计候选和 run；取消不能免费重置预算。恢复时以 state/artifacts 重算并修复 summary，summary 不是不可校验的第二事实源。

### 验收

- 参数化变更 `spec_id`、`created_at`、`timeout_ms`、`max_rounds`、validation、provenance、数据库路径别名和同库 symlink 均不能产生新预算。
- 只有数据库 fingerprint、patch/content digest、CWE 或精确 Source/Sink locus 等稳定漏洞证据发生实质变化时，才允许进入新 case admission；运行策略变化不能触发。
- failed、cancelled、进程崩溃和 Pi reload 后，`total_candidates` 等于该 case 全部 artifacts 中的唯一候选数。
- 未出现显式批准时，第二 attempt 在执行 CodeQL 前返回稳定领域错误或恢复原终态。

## Gate R8.2：Atomic Verify Outcome

### 设计

1. 新增版本化 `QueryVerificationOutcome`，同一响应原子返回 `verification`、`case_summary` 和 `terminal_reason`。
2. 在构造返回值前完成预算判定。第三个失败候选的 `repair_brief.next_action` 必须为 `stop`，case/run 同时为 `budget_exhausted`。
3. `codeql_query`、CLI 和其他 Agent 复用同一 outcome；Pi 不需要额外 status 调用才能知道是否停止。
4. Pi UI/最终回答只读取 outcome 或随后读取的 CaseRunSummary；如果 summary 与 run state 不一致，Core 先 reconcile，再对外返回。

### 验收

- 第一、第二次可修复失败返回 `revise_candidate`；第三次失败返回 `stop`、`budget_remaining=0` 和相同 case fingerprint。
- 第四个候选不会进入 renderer、文件写入或 CodeQL runner。
- Pi RPC E2E 明确断言第三次响应和 footer/widget 均为 budget exhausted，不依赖模型自觉计数。

## Gate R8.3：Strict Semantic Admission

### 设计

1. 用显式枚举替代 `strict_semantics?: boolean` 的隐式 provenance 推断，例如 `semantic_mode=strict_location | exploratory_label`。
2. 有 fixed database 且要获得 `differential` 等级时，必须使用 `strict_location`，并提供 source/sink 的规范化 repo-relative file、line；label-only 只能获得较低、不可发布的验证等级。
3. SARIF URI 以数据库 source location prefix 和统一 URI 解码规则规范化；strict 比较禁止 basename fallback。
4. 必须在同一条有方向的 flow 上分别匹配 source endpoint 和 sink endpoint；路径中间同名位置不能替代端点。
5. evidence 记录 expected/observed 的规范化路径和匹配策略，便于复核。

### 验收

- `src/app.py` 与 `app.py`、`a/app.py` 与 `b/app.py`、URI 编码路径和反向路径分别有负例。
- strict 缺位置在 start 前失败；exploratory label-only 不得返回 `differential`。
- kohya_ss 必须以完整 repo-relative path 和精确行号再次通过 1/0 + flow。

## Gate R8.4：Structured-only Pi 与真实诊断

### 设计

1. Pi 的 `codeql_query` schema 只接受 `PythonPathQueryCandidate`；raw QL 保留在 CLI/SDK 的显式高级入口，不能与 Pi schema 使用同一 union。
2. raw QL metadata preflight 只解析文件开头合法 QLDoc metadata block；普通注释、字符串或查询正文中的 `@kind/@id` 不得通过。
3. renderer 继续拥有 QLDoc、imports、Config、Flow、PathGraph 和 select；对 predicate fragment 增加结构边界校验，禁止通过括号/声明逃逸固定 envelope。
4. 解析 CodeQL `--format=json` 诊断，持久化稳定 code、message、line/column 和阶段；整段 stdout/stderr 只作为有界、脱敏的补充证据。
5. `next_action` 按原因分类：候选语法/API 错误为 `revise_candidate`，瞬时 timeout/process 错误为 `retry_operation`，预算或成功终态为 `stop`。

### 验收

- Pi RPC 提交 raw `ql_text` 在 CodeQL 前被 Schema 拒绝；CLI raw replay 仍可使用。
- 单行注释、块注释但非 QLDoc、字符串内伪 metadata 都被 preflight 拒绝。
- kohya 已观察的 module/import/type/分号错误至少各有一个位置化 fixture，Repair Brief 不返回级联业务诊断。
- renderer 的 brace/declaration escape 反例在 compile 前被拒绝。

## 完成条件

R8 仅在以下条件全部满足时标记 `completed`：

1. 上述四个反例均转为自动化回归，并在修复前可稳定复现、修复后稳定失败或得到正确终态。
2. `npm run check`、integration、Pi RPC E2E、跨进程竞争和 V1 非真实回归全部通过。
3. 使用 CodeQL 2.26.1 对 kohya_ss strict candidate 再次得到 vulnerable 1 result/至少 1 flow、fixed 0，并完成 relocated Query Pack replay。
4. CaseRunSummary 与 artifacts 重算一致，Pi 第三次失败后不再提出第四个候选。
5. 主计划把 R1-R7 标记为“实现完成、验收待收口”；直接影响生成循环的部分由 M3 G0 接管，M2.2 继续暂缓。

## 与 M3 的交接

1. case budget、第三次失败 stop 和 strict path 三项进入 M3 G0，与 Language Port 抽取一并实现。
2. 没有 API/key 时直接实施确定性 renderer、probe、capability fixtures 和多语言 Golden，不转去做 Case Bootstrap。
3. 用户提供并批准 generator、模型和参数后，优先执行 Python 与 JavaScript/TypeScript 真实生成 benchmark。
