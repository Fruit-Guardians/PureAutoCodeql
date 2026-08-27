# Pi Native 真实项目失败基线：kohya_ss

- 日期：2026-08-24
- 状态：`R1-R7_implemented_R8_acceptance_in_progress`
- 类型：真实 Pi Agent + 真实 CodeQL 2.26.1 + 真实 vulnerable/fixed 数据库
- 模型：`openai-codex/gpt-5.6-luna`，medium reasoning
- 结论：验证器正确拒绝错误查询，但 Pi 查询合成、case 级预算和最终报告不合格

## 测试目标

在不读取 reference query、不建库、不安装或构建项目的前提下，针对 `kohya_ss` 的 `images_dir → subprocess.run(..., shell=True)` 命令注入生成 Python CodeQL path query；要求 vulnerable 为 1 result/至少 1 flow，fixed 为 0，最多三个候选，通过后 finalize。

## 实际结果

- 没有 finalize，没有伪造 Query Pack 成功。
- 第一个 workflow：三个候选全部 compile failed。
- 第二个 workflow：前两个候选 compile failed，第三个 compile passed，但 vulnerable/fixed analyze 都因缺少 `@kind` 元数据失败。
- 两个 run 最终都仍为 `running`，没有进入明确的 `budget_exhausted` 终态。
- 实际共提交 6 个候选、启动 2 个 workflow；最终自然语言报告错误地声称“共生成/修订 3 个候选”。

Run 证据：

- `run_mt6u7xtg_3t6l7604zz`：`kohya-cmd-injection-r1/r2/r3`。
- `run_mt6ucnay_evqkqrwls2`：`kohya-cmd-injection-final-r1/r2/r3`。
- Pi session：`01a03263-b846-70d5-a53e-4f687cd9eaa9`。

会话共 30 个 assistant turns、19 次 bash、2 次 database inspect、2 次 workflow start、6 次 query verify。session usage 累计为 input 105,411、output 7,691、cache read 579,072、turn-total 692,174 tokens；该数字包含逐轮重复和 cache read，用于衡量 Agent Loop 开销，不作为唯一输入 token。

## 候选失败分类

### Workflow 1

1. r1：使用 `class Config implements ...`，缺少正确 new DataFlow import，产生级联解析错误。
2. r2：使用不存在的 `TaintTracking::ConfigSig`，仍未建立正确的 `DataFlow::ConfigSig` module。
3. r3：虽接近 module 写法，但仍使用不存在的 `DataFlow::CallNode`，并在错误节点类型上调用 `getNode()`。

### Workflow 2

1. r1：在 `import Flow::PathGraph` 后添加多余分号。
2. r2：`module Flow = TaintTracking::Global<Config>` 缺少分号。
3. r3：compile 通过，但完整 query 没有 QLDoc metadata；两次 analyze 均返回 `NO_KIND_SPECIFIED`。

fixed 的 0 result 不能计为差分成功，因为 fixed analyze 的状态是 `failed`，不是成功执行后的零结果。

## 根因

### P0：预算只绑定随机 run，没有绑定用户 case

Core 只在“第四个候选提交到同一 run”时返回 `QUERY_BUDGET_EXCEEDED`。第三个失败后 run 仍是 `running`；Agent 通过修改 `spec_id` 新建 workflow，绕过了用户要求的三个候选总预算。

### P0：Pi 让模型生成全部 QL 样板

配置 module、固定 imports、Flow alias、PathGraph、select 形状和 QLDoc metadata 都是确定性样板，却全部交给模型自由生成。六个候选中五个失败都属于样板/API 语法问题，而不是漏洞 Source/Sink 推理失败。

### P1：V1 知识没有可靠迁移到 V2

V1 已包含 Python new DataFlow API 模板和常见错误规则；V2 的 Pi guidance 只有通用五步说明，没有向模型提供经过当前 CodeQL pack 编译验证的最小骨架。不能直接复制全部 V1 prompt，因为其中也存在 select 参数数量和旧 API 的互相矛盾内容；需要提炼并以编译测试固化。

### P1：诊断存在阶段级联和重复

compile failed 后，Core 仍追加 result mismatch、flow missing、semantic mismatch 和 empty result；同时 runner 与 Core 重复产生 `QUERY_COMPILE_FAILED`。analyze failed 后也继续把 0 当作业务结果判断。这些不是独立根因，会扩大上下文并误导修订。

### P1：compile 与 analyze 之间缺少 metadata preflight

`codeql query compile` 可以通过没有 `@kind` 的查询；系统随后在 vulnerable 完整执行并解释结果时才失败，又继续执行 fixed，浪费两次数据库分析。

### P1：最终报告不是确定性事实源

Agent 最终摘要依赖会话记忆，只统计了第二个 workflow。系统没有提供 case 级汇总来强制报告总 run 数、总候选数、预算状态和最终失败阶段。

### P1：strict Source/Sink 期望没有落到可验证位置

Pi 创建的两个 VulnerabilitySpec 只保存了 source/sink label 与 description，没有 file/line。当前 SARIF label fallback 依赖路径消息包含期望 label；普通 `source`/`sink` 标签不会匹配 `images_dir parameter` 或 `subprocess.run with shell=True`。因此即使补上 `@kind` 并得到正确 flow，仍可能在 `QUERY_SEMANTIC_MISMATCH` 处失败。严格模式必须在 workflow start 前解析并确认 source/sink 位置，或明确降级验证级别，不能静默使用脆弱的文本包含判断。

## 修复计划

### R1：case 级预算与终态

1. 增加稳定 `case_fingerprint`：由漏洞/patch digest、vulnerable/fixed database fingerprint 和语言组成，不能由模型任意指定。
2. 同一 case 默认只能有一个 active attempt；重复 start 返回已有 workflow，而不是创建新 run。
3. 第三个候选失败后立即进入 `budget_exhausted` 终态，并持久化终止原因。
4. 新 attempt 必须通过显式用户批准，并继承 case ledger；报告同时展示本 attempt 与 case total。
5. Pi session 内再次 start 同一 case 时，Extension/Core 均确定性拒绝或恢复原 run。

### R2：结构化 Python Query Draft

Pi 默认不再提交自由形态完整 QL，而提交 `PythonPathQueryDraft`：

- query id/name/description；
- source predicate body；
- sink predicate body；
- 可选 additional flow step/sanitizer/helper；
- result message 与 rationale。

确定性 renderer 负责并锁定：

- 标准 QLDoc metadata，包括 `@kind path-problem` 和合法 `@id`；
- Python new DataFlow imports；
- `module Config implements DataFlow::ConfigSig`；
- `module Flow = TaintTracking::Global<Config>;`；
- `import Flow::PathGraph`；
- `Flow::PathNode`、`flowPath` 和正确 select envelope。

CLI/高级调用仍可提交 raw QL，但必须经过同一 preflight；Pi 主流程优先使用结构化 draft。

### R3：两级编译与元数据预检

1. 先执行 `codeql query compile --check-only --format=json`，将位置、消息和错误类别解析为结构化诊断。
2. renderer 后增加 metadata/schema preflight；缺少或非法 `@kind/@id` 在数据库执行前拒绝。
3. check-only 与 metadata 通过后才做完整 compile/analyze。
4. vulnerable analyze 发生基础执行错误时不运行 fixed；只有 vulnerable 成功后才执行 fixed 差分。

### R4：阶段化 Repair Brief

1. compile failed：只返回去重后的 compile 根因，不产生结果数、flow、semantic 或 fixed 诊断。
2. vulnerable analyze failed：只返回 analyze 根因，不把失败状态的 0 当作业务结果。
3. analyze 成功后才执行 result/flow/semantic/fixed policy。
4. 增加 `next_action: revise_candidate | retry_operation | stop`，不再用单一 `retryable` 同时表达基础设施重试和候选修订。
5. 常见错误映射为短 hint code，例如 `PY_CONFIG_REQUIRES_MODULE`、`PY_NEW_DATAFLOW_IMPORT_REQUIRED`、`QUERY_METADATA_KIND_REQUIRED`。

### R5：经过编译验证的 Python 能力包

1. 从 V1 知识中提炼最小 new DataFlow API，不直接整体搬运互相矛盾的旧 prompt。
2. 每个类型、谓词和骨架片段必须针对当前安装的 `codeql/python-all` pack 进行 compile fixture 验证。
3. Pi generate guidance 只注入短骨架、允许的节点类型和禁止模式；不要求 Agent 用 bash 搜索整个 QL pack。
4. 记录 CLI、query pack 和能力包版本，版本不匹配时降级为需要重新验证。

### R6：确定性 Case Summary

Core 输出版本化 `CaseRunSummary`，至少包含：case fingerprint、attempt/run 数、候选总数、最终阶段、预算使用、每轮根因、是否 finalize、pack id。Pi 的最终回答必须基于该对象，不自行估算。

### R7：Strict Spec Preparation

1. `workflow start` 的 strict differential 模式要求 source/sink file + line，缺失时返回 `SPEC_SEMANTIC_LOCATION_REQUIRED`。
2. Case Bootstrap/source context 负责从 patch、源码和数据库上下文生成候选位置，并在进入 query generation 前确认。
3. 只有显式宽松模式才允许 label-only expectation，并将验证级别标为非 strict；label 文本匹配不能获得 strict/differential admission。

## 回归验收

1. 同一 case 用完三轮后，第二次 workflow start 不得重置预算；两个 run/六个候选的复现测试必须失败在第二次 start 之前。
2. 第三个失败候选后 run 进入明确终态，status 不再显示 `running`。
3. 缺少 metadata 的 raw query 在任何 database analyze 前被拒绝。
4. compile failed verification 只含一个根因族，不出现 result/flow/semantic 级联诊断。
5. vulnerable analyze failed 时 fixed 不运行。
6. 结构化 draft renderer 的 golden skeleton 在 CodeQL 2.26.1 + `python-all` 7.2.1 下真实 compile 通过。
7. 重新执行 kohya_ss Pi native 测试：一个 case、一个 workflow、最多三个候选；通过 1/0 + 预期 flow 后 finalize，并由 relocated Query Pack replay。
8. 最终 CaseRunSummary 与实际 artifacts 数量严格一致。
9. strict kohya case 的 Spec 在首个候选前已经包含可验证的 source/sink file + line。

## 对 M2 状态的影响

- 本次属于真实模型 diagnostic failure，不计入 C6 的 counted 4/5。
- M2/M2.1 继续保持 `in_progress`。
- R1-R7 主体实现已落地，但 2026-08-24 复核发现 admission 语义仍有缺口；先完成 R8，再等待获准的真实 generator/key 做五次 counted Golden。

## R1-R7 实现后验证与复核（2026-08-24）

- case ledger、`budget_exhausted` 和 `CaseRunSummary` 已实现；但 fingerprint 仍包含 `timeout_ms`、validation、provenance 和用户提交的数据库元数据。最小反例证明只改 `timeout_ms` 即可创建新 case/run 并重新开放预算，因此 R1 尚未通过最终验收。
- Pi 默认提交 `PythonPathQueryDraft`；Core 固定渲染 metadata、Python DataFlow 骨架和 PathGraph。raw QL 仍可用于 CLI，但必须通过同一 metadata preflight。
- query verify 先做 metadata preflight 和 `query compile --check-only --format=json`，再做完整 compile；vulnerable 失败时不会执行 fixed，也不会制造“失败后的零结果”。
- 第三个失败候选虽然会持久化 `budget_exhausted`，但当轮 verify 仍返回 `next_action=revise_candidate` 且不含 case summary；strict 路径还存在 basename fallback，raw metadata preflight 也会接受普通注释中的伪 metadata。
- 真实 CodeQL 2.26.1 + kohya_ss vulnerable/fixed 数据库验证已通过：run `run_mt6vzne5_6r1qgx4lf2`，vulnerable 为 1 result/1 flow，fixed 为 0 result/0 flow，verification 为 `differential`，并成功 finalize Query Pack。
- 将 Query Pack 复制到独立临时目录后，CLI 在不调用模型的情况下 replay 同一 vulnerable/fixed 数据库，结果仍为 1/0 differential passed。
- Pi RPC fake E2E 已覆盖结构化 draft 工具调用、取消、reload、退出恢复和工具错误；这不是 counted LLM 结果。真实 Pi native 失败记录仍保留，尚未声称 4/5。
- 下一步按 [M2.1 R8 Case Admission 收口计划](./m2-1-r8-admission-hardening.md) 修复并补充对抗测试；R8 完成前不执行 counted Golden。

## 2026-08-26 Pi native 重跑结果

- 使用 piagent 内置 `openai-codex/gpt-5.6-luna`，对真实 `bmaltais/kohya_ss` 修复前后源码和两份 CodeQL 数据库执行一次 native Pi Agent Loop。
- 单 workflow、单正式候选完成 `database inspect → workflow start → Source/Sink probe → LSP draft(clean) → CLI verify → workflow status → finalize`；未读 reference query、未建库、未运行目标项目构建。
- 结构化 sink 为 `subprocess.run` 第一个参数且 `keyword_name=shell`、`keyword_value=true`；vulnerable 为 `1 result / 1 flow`，fixed 为 `0 result / 0 flow`，verification level 为 `differential`。
- 生成的 Query Pack 已由独立 CLI replay workflow 再次验证通过，证明 pack 可脱离原 Pi 会话重放。该次是一个真实 native 成功样本，不替代 JavaScript/TypeScript、Java/Kotlin、C/C++ 的模型验收门槛。
- 真实运行暴露并已修复一个生成能力缺口：原结构化 matcher 无法表达调用关键字常量，导致 `shell=True` 与 fixed 版本混淆；M3 matcher 现在支持 `keyword_name`/`keyword_value`，Python renderer 已按真实 CodeQL API 生成约束。
