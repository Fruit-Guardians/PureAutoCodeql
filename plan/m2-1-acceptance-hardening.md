# M2.1 验收可信化迭代计划

- 状态：`in_progress`
- 日期：2026-08-24
- 所属里程碑：M2 Python 查询生成闭环
- 目标版本：V2 `0.2.0` 候选

## 一句话目标

把已经跑通的 Python Query Workflow 加固为结果可信、状态不丢、产物可独立复现的验收闭环，再执行真实模型五次 Golden。

## 为什么先做 M2.1

M2 主链路已经具备 Spec、候选、compile/analyze、差分验证、checkpoint、Pi、CLI 和 Query Pack，但当前验收仍存在会扭曲 4/5 结论的问题：

1. 同一 run 并发 verify 会覆盖 workflow state，并可能产生底层 `ENOENT`/`RUN_LOCKED`。
2. 同一 `candidate_id` 更换内容后会错误复用旧 verification。
3. Golden 只检查“存在 code flow”，没有证明命中预期 Source/Sink。
4. external generator 可以接触仓库中的 reference query，`reference_query_excluded` 目前只是声明。
5. Query Pack 记录的 `database analyze` 命令缺少强制 `--output`，现有 CLI replay 也没有从导出的 pack 执行该命令。
6. Golden 报告没有记录 token 和完整模型参数，Pi workflow start 没有传递取消信号。

因此，本轮不扩展第二门语言，不把真实模型五次运行当作当前实现的直接验收；先修复验收系统本身。

## 设计约束

1. 保持 **Pi-first，但不 Pi-only**：所有修复进入 Contracts、Core/Application 和 Adapters，Pi 仍是薄扩展。
2. Core 不依赖 Node 文件系统、Pi、模型 SDK 或 CodeQL CLI 命令细节。
3. 同一 run 的变更必须具备跨进程一致性；不依赖单 Node 进程内 mutex。
4. 状态冲突必须在执行 CodeQL 前确定性拒绝或串行化，不能执行后丢结果。
5. Golden 的“成功”必须证明预期语义、差分结果、无 reference 泄漏和产物自复现。
6. fake、手工真实 CodeQL 和真实模型结果继续分层记录，互不冒充。

## 非目标

- 不增加 JavaScript/TypeScript 或其他 CodeQL 语言。
- 不实现自动建库、目标项目构建、联网依赖安装或无头 API 服务。
- 不实现 Partial Flow、断流定位、自动变体扩散或通用漏洞分析。
- 不迁移、删除或冻结 V1。
- 不在 Extension 内启动第二个 Agent Loop。

## Gate C1：状态一致性与幂等性

### 实现

1. 在 Core 增加抽象的 per-run operation coordinator；Node adapter 使用独立 owner-token workflow lease，不能复用 manifest 的非重入锁。
2. `verify` 从读取 state、校验预算和候选身份、执行 CodeQL、写 candidate/verification/state 到 checkpoint，必须处于同一 operation lease。
3. `finalize` 与 `verify` 使用同一 operation lease；finalize 不能与候选写入交错。
4. operation lease 等待必须有上限并支持 AbortSignal；超时返回明确的 `WORKFLOW_BUSY` 或同等领域错误，不能泄漏文件系统错误。
5. `writeTextAtomic` 使用同目录、每写入者唯一的临时文件名，rename 后清理自己的临时文件。
6. 为候选计算稳定 digest。相同 id + 相同 digest 返回原 verification；相同 id + 不同 digest 返回 `QUERY_INVALID_CANDIDATE`，不执行 CodeQL。
7. budget 以已持久化的不同 candidate digest 为准；并发请求不能突破 `max_rounds`。

### 验收

- 100 轮、每轮 24 个同进程竞争者，以及 24 个独立 Node 子进程竞争同一 run。
- 成功请求数与最终 candidates/verifications 数量完全一致；其余请求在执行前得到领域错误。
- 不出现 lost update、重复预算消费、`.tmp` 残留、`ENOENT` 或底层 `RUN_LOCKED` 泄漏。
- 相同候选重放不重复执行；篡改 QL、round、parent 或 spec 之一都会被拒绝。
- 进程退出、取消和超时后 lease 可安全释放或由死亡 PID 接管。

## Gate C2：Source/Sink 语义验真

### 实现

1. 扩展 SARIF 摘要契约，保留有界的 `threadFlow` 路径、首尾 location、rule id 和对应 result；完整 SARIF 仍作为 artifact 保存。
2. Golden Spec 必须从共享 `test/golden/manifest.json` 填入 source/sink file + line；不能只依赖自然语言 description。
3. Core 在同一条 code flow 上匹配预期 source 和 sink，路径方向、文件规范化和行号策略必须确定性。
4. source/sink 提示在普通产品输入中仍可选；但 M2 Golden 缺失提示时直接判定 evaluator 配置无效。
5. 新增 `QUERY_SEMANTIC_MISMATCH` 诊断，区分“有结果但路径错误”和“完全没有 code flow”。
6. `semantic_matches` 改为结构化证据，不能继续用 rule id 冒充语义匹配。

### 验收

- 正确 query：vulnerable 产生同一条预期 Source→Sink flow，fixed 为 0，判定通过。
- 错误 flow query：即使 result=1、flow=1、fixed=0，也必须因端点不匹配失败。
- source 正确但 sink 错误、sink 正确但 source 错误、路径方向反转分别有回归测试。
- evidence 和 manifest 能指出匹配的实际路径以及使用的期望位置。

## Gate C3：可信 Golden evaluator

### Generator 分级

1. `counted` 模式只接受以下之一：
   - 仓库内受审计、无文件工具的 provider adapter；
   - 运行在不挂载仓库/reference/baseline 的 OS 或容器沙箱中的 wrapper。
2. 任意普通 external wrapper 只能进入 `diagnostic` 模式，其结果不得计入 4/5。
3. generator 输入使用独立临时目录和净化后的环境变量；不发送 fixture 路径、reference 文件名或 baseline 内容。
4. reference query 只在 generator 完全退出后由 evaluator/oracle 侧读取；generator 生命周期内不可访问。
5. 增加候选/reference 内容泄漏检测作为第二道防线；检测命中时整次运行标记 `reference_leak`，不得计分。

### 版本化运行记录

每次独立运行必须持久化：

- provider、model id、adapter/wrapper 版本；
- temperature、top-p、seed 和其他实际参数；
- prompt/template 版本与输入哈希，不记录密钥；
- input/output/cache token，provider 不提供时标记 `usage_unavailable`，该运行不得作为正式成本基线；
- 每轮候选 digest、父候选、诊断、耗时、退出原因；
- CodeQL CLI/extractor 版本、数据库 fingerprint；
- evaluator 版本、平台和最终是否计入 4/5。

### 验收

- 能用恶意测试 wrapper 证明 reference 文件访问被阻止，或该 wrapper 被降级为不可计分模式。
- exact-copy/canary 泄漏能被 evaluator 确定性识别。
- 缺少 usage、模型 id、参数或独立运行标识时，报告 schema 校验失败，不能静默写 `null`。
- 五次运行使用五个独立 run/session，不共享候选、诊断或模型上下文。

## Gate C4：Query Pack 独立复现

### 实现

1. manifest 内文件路径统一定义为相对 Query Pack 根目录，例如 `query.ql`、`qlpack.yml`，不混用 run-root 前缀。
2. replay 参数数组加入 `--output=results.sarif`，固定线程数并记录必要 CodeQL 参数。
3. 新增确定性 CLI：`query-pack verify <pack-dir> --vulnerable-db <path> [--fixed-db <path>]`。
4. replay 从 pack 中读取 spec/query/verification，不访问原 run artifact，不调用模型。
5. 支持数据库路径覆盖；manifest 中原始路径只作为 provenance，不能作为“portable”的依据。
6. replay 重新执行 compile、vulnerable/fixed analyze 和语义匹配，并输出新的 replay evidence。

### 验收

- 将 Query Pack 复制到新的临时目录并删除原 run 目录后，replay 仍可通过。
- 直接执行 manifest 记录的参数数组能产生可解析 SARIF。
- 篡改 query、spec 或 verification 后，digest 校验失败。
- fake replay、真实 CodeQL replay 和 npm 打包后安装 replay 分别有测试。

## Gate C5：Pi/API 取消与回归

### 实现

1. `ApplicationApi.workflowStart` 接受 `CodeqlOperationOptions`，Pi 将 tool AbortSignal 传入 database inspect。
2. workflow start 取消后持久化 `cancelled`，错误包含 runId；两个数据库之间取消不能继续 inspect fixed database。
3. query verify 在等待 operation lease 和运行 CodeQL 时都响应同一个 AbortSignal。
4. Pi Extension 继续只做参数解析、信号转发和结果包装，不增加业务判断。

### 验收

- Pi RPC E2E 覆盖 start-inspect 取消、等待 lease 取消、query 子进程树清理、reload 后 cancelled 状态恢复。
- `npm run check`、integration、E2E、lock、M2 fake Golden、V1 非 real 测试和 V1 real CodeQL 全部回归。
- Windows 仍未完成时继续明确标为未验收，不扩大支持声明。

## Gate C6：真实模型五次 Golden

只有 Gate C1-C5 全部通过后才能执行。

1. 锁定一个获准的 counted generator、模型版本和参数。
2. 连续执行五次独立生成，每次最多三轮。
3. 每次成功必须同时满足：
   - 无 reference 泄漏；
   - compile 通过；
   - vulnerable 命中预期 Source→Sink；
   - fixed 为 0；
   - Query Pack 在新目录中 model-free replay 通过；
   - 运行元数据完整。
4. 至少 4/5 才通过 M2 准入；不足 4/5 时 M2 保持 `in_progress`，依据失败分类进入提示词/诊断迭代，不能用 fake 或 reference query 补齐。

## 推荐实施顺序

1. 先写 C1 的并发、幂等和原子写失败测试，再实现 operation coordinator。
2. 扩展 SARIF/Contracts，完成 C2 的错误 flow 反例。
3. 修正 Query Pack schema 与 replay CLI，完成 C4。
4. 版本化 Golden report 和 generator protocol，完成 C3。
5. 补齐 Pi signal 传播及全量回归，完成 C5。
6. 冻结代码与 evaluator 配置，执行 C6 五次真实 Golden。

这个顺序避免先改变 evaluator 协议后又因状态或证据契约变更重复返工。

## 主要交付物

- Core：operation coordinator port、候选 digest、语义验收与新错误分类。
- Node adapters：跨进程 workflow lease、唯一原子临时文件、SARIF flow 解码。
- Contracts：结构化 flow evidence、candidate digest、Golden run/report schema、Query Pack replay schema。
- CLI：独立 `query-pack verify`。
- Pi Extension：workflow start/verify 的完整 AbortSignal 传播。
- Tests：并发压力、错误 flow、reference 泄漏、pack relocation replay、Pi 取消。
- Artifacts：五次真实 Golden 的版本化报告和每次成功的可复现 Query Pack。

## Definition of Done

M2.1 只有在以下条件全部满足时标记 `completed`：

1. Gate C1-C5 的自动化和真实 CodeQL 验收全部通过。
2. evaluator 能阻止或识别 reference 泄漏，并证明错误 Source/Sink 无法通过。
3. 同一 run 并发压力测试无状态丢失、底层文件错误或预算绕过。
4. 每个成功 pack 删除原 run 后仍能独立 replay。
5. 五次 counted Golden 至少 4/5 通过，运行记录完整且可审计。
6. 主计划、README、decisions 和支持声明与真实结果同步，不使用“完整”“portable”“已完成”等超出证据的表述。

## 本轮实际记录（2026-08-24）

- C1 已实现并通过：Core 使用独立 per-run workflow lease，manifest lock 保持短事务；candidate digest 保证同 id 同内容幂等、内容变化在 CodeQL 前拒绝；Node 原子写入使用唯一临时文件。M2 workflow 同进程并发回归与 24 个独立 Node 子进程竞争均无 lost update、`RUN_LOCKED` 泄漏或预算绕过；既有 lock suite 的 100 轮×24 竞争和临时目录清理继续通过。
- C2 主体已实现，最终验收在 R8 重开：SARIF 解析已保留有界 `flow_evidence`、首尾节点、result location 和结构化 semantic matches，真实 CodeQL 2.26.1 隔离数据库为 vulnerable 1 result/1 flow、fixed 0；但 strict path 比较仍有 basename fallback，`src/app.py` 可被 `app.py` 错误满足，需按 R8 修复后才能标记通过。
- C3 已实现工程闸门：generator 输入使用净化 spec、独立临时 cwd 和环境白名单；reference query 只在 wrapper 退出后读取并做 exact-copy 检测；wrapper 必须返回 provider、model、adapter version、参数和 input/output/total token usage，普通 external wrapper 只能 diagnostic。无 `PURE_AUTO_CODEQL_M2_GENERATOR` 时 `npm run test:m2-golden-real` 明确 BLOCKED，未计入 4/5。
- C4 已实现并通过：Query Pack 文件路径改为 pack-root 相对路径，manifest 记录 compile/vulnerable/fixed 参数数组、输出 SARIF 和 integrity digest；CLI `query-pack verify` 支持数据库覆盖、篡改检测和无模型重放。fake replay、篡改 query 拒绝和真实 CodeQL 2.26.1 relocated replay 均通过，真实 replay 为 differential passed（1/0）。
- C5 已实现并通过：Application/Pi workflow start 传递 AbortSignal；start-inspect 取消、query lease waiter 取消和 Pi RPC 取消均持久化/返回正确 runId 语义。V2 `npm run check` 为 59 tests passed，integration 18、lock 11、Pi RPC E2E 通过；V1 非 real 为 142 passed、2 skipped、4 deselected，V1 real CodeQL 为 3 passed。
- C6 尚未执行：当前没有获准的 counted generator、模型版本和凭据。M2/M2.1 不宣称完成，4/5 仍未计分；R1-R7 主体虽通过既有 fake/真实 Core/CLI 回归，但 admission 对抗复核未通过，必须先完成 R8，之后才可冻结 wrapper/参数并执行五次独立 Golden。
- 外部真实项目接入已补齐：`test/m2-golden-real.mjs` 支持外部 case、vulnerable/fixed 数据库和显式 workspace root；新增 `test/m2-real-kohya.case.json` 与 OpenAI-compatible wrapper。使用 `bmaltais/kohya_ss` 修复前后 commit、CodeQL 2.26.1 `--build-mode=none` 建库后，严格候选真实验证为 vulnerable 1 result/1 flow、fixed 0；外部 evaluator diagnostic 5/5 成功且 5/5 Query Pack replay 通过。该静态 wrapper 不计入 4/5，C6 counted 仍等待真实 API/key。
- Pi Native 真实模型 diagnostic 失败：`gpt-5.6-luna` 在 kohya_ss 上实际启动 2 个 workflow、提交 6 个候选；5 个因 Python QL 样板/API 语法失败，最后一个 compile 通过但因缺少 `@kind` 在 analyze 阶段失败。两个 run 均未 finalize 且错误保持 `running`，最终回答又只报告 3 个候选。详见 [Pi Native kohya_ss 真实失败基线](./m2-pi-native-real-failure-kohya.md)；M2.1 增加 case 级预算、结构化 Python Query Draft、metadata preflight、阶段化 Repair Brief 和确定性 Case Summary 闸门。
- R1-R7 实现回归：V2 `npm run check` 为 65 passed，`npm run test:integration` 为 18 passed，Pi RPC E2E 通过；既有 V1 非 real 为 142 passed、2 skipped、4 deselected，V1 real CodeQL 为 3 passed。真实 kohya_ss candidate 为 vulnerable 1 result/1 flow、fixed 0，relocated Query Pack CLI replay 通过。但新增最小反例确认 fingerprint 策略绕过、第三次失败响应错误、strict basename 误匹配和伪 metadata 放行，详见 [R8 收口计划](./m2-1-r8-admission-hardening.md)。
