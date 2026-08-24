# M0 锁收尾与 M1 Golden Baseline 实施提示词

你负责完成 PureAutoCodeQL V2 的 M0 最后一个阻塞项，并在通过独立验收后建立 M1 Golden Cases 与 V1 基线。本轮禁止实现 LLM 查询生成、数据库 bootstrap、目标项目联网构建或首门语言端到端原型。

工作目录为仓库根目录。先阅读：

- `AGENTS.md`
- `plan/README.md`
- `plan/v2-codeql-agent.md`
- `plan/decisions.md`
- `plan/implementation-agent-prompt.md`
- `v2/README.md`

必须保持以下已接受原则：

- Pi-first，但不 Pi-only。
- Core 不依赖 Pi，Pi Extension 保持薄入口。
- 强壮性和解耦属于准入条件。
- V1/V2 并行，达到 Golden Cases 门槛前不得删除或替换 V1。

## Gate A：修复 M0 跨进程锁

### 已确认缺陷

当前 `NodeFileSystemPort.acquireLock()` 使用：

1. 读取旧锁并判断可回收；
2. 直接 `unlink(lockPath)`；
3. 循环重新 `open(lockPath, "wx")`。

这是检查后删除的 TOCTOU。多个接管者可能都判断旧锁死亡，其中一个接管者会删除另一个刚创建的新锁。当前 `release()` 也无条件删除路径，旧 owner 可能删除新 owner 的锁。审计压力测试在 100 轮、每轮 40 个竞争者中观察到 20 轮互斥失效。

### 必须满足的锁语义

- acquire 必须有唯一、不可复用的 owner token。
- 正常竞争时最多一个 owner 进入临界区。
- 失效锁接管必须通过原子文件系统操作竞争，不得继续使用“检查后直接删除共享锁路径”。
- release 只能释放当前 owner 自己的锁；路径已被替换时不得删除新 owner 的锁。
- 活 PID 的锁不得仅因时间较老而被接管。
- 死 PID 的锁可以恢复；没有有效 PID 的损坏锁只能在超过 stale threshold 后恢复。
- 接管、释放和清理中的 ENOENT/EEXIST 等并发结果必须被当作状态变化重新竞争，不得扩大互斥窗口。
- 保持 `FileSystemPort`/`FileLock` 抽象合理；如果所有权验证需要扩展契约，应先修改 contracts/core tests，再修改 Node adapter。
- 可采用经过验证的锁库，或使用原子目录创建、唯一 tombstone/rename 和 owner metadata 自行实现；无论选择哪种方案，都必须说明跨平台语义和失败模式。

### 必须新增的测试

至少覆盖：

1. 单进程正常互斥。
2. 死 PID 锁接管。
3. 活 PID 旧锁不得接管。
4. 损坏锁在 stale threshold 前后行为。
5. 20 个以上并发接管者争抢同一个死亡锁，临界区 `maxActive` 必须始终等于 1；循环至少 100 轮。
6. 使用独立 Node 子进程的真实跨进程竞争测试，而不只是在同一事件循环中并发 Promise。
7. owner A 的过期 release 不得删除 owner B 的锁。
8. owner token、锁文件或锁目录被替换/损坏时，release 不得破坏其他 owner 状态。
9. lock 测试的临时 artifact 必须写入隔离临时目录并清理。

压力测试不能只打印统计；发现一次 `maxActive > 1` 就必须失败，并输出最小诊断信息。

### M0 补充兼容性

- `parseDatabaseMetadata` 同时兼容 CodeQL `resolve database --format=json` 的 JSON string、`null`、单个 `language`、`primaryLanguage` 和 `languages[]` 形式。
- 明确 V2 M0 的平台支持范围。若声明 Windows 支持，必须补完整子进程树清理实现和 Windows CI；若本轮不支持，README 中明确标记 Windows process-tree cleanup 尚未验收，不得暗示全平台完成。

### Gate A 验收

完成代码后执行并记录：

```text
cd v2
npm run check
npm run test:integration
npm run test:e2e
```

此外执行新的锁多进程压力测试。存在 CodeQL CLI 时，使用隔离临时源码创建一个最小数据库并执行真实 inspect；数据库和临时产物不得写入仓库。

只有所有互斥和所有权测试通过，才允许把 M0 改回 `completed`。若 Gate A 失败，停止，不得进入 Gate B。

## Gate B：建立 M1 Golden Cases 与 V1 基线

仓库当前已有：

- `test/golden/java_path_traversal`
- `test/golden/python_command_injection`
- `test/golden/cpp_buffer_overflow`
- `test/test_codeql_golden.py`

真实 CodeQL 基线当前为 3 passed，但只验证正向源码产生非空结果和 code flow。M1 的目标是把这些 fixture 提升为 V1/V2 共用、可重复、可比较的数据契约，而不是增加更多演示查询。

### Case contract

为 Golden Case 定义版本化 manifest/schema。至少包含：

- case id、schema version、language、CWE/漏洞类别；
- 漏洞描述和可选补丁；
- vulnerable source、fixed source 或明确的 patch application 关系；
- CodeQL build mode 和可选 build command；
- reference query/qlpack；
- 预期 source、sink、关键位置或稳定的语义标识；
- vulnerable/fixed 的最小与最大结果期望；
- 是否必须产生 code flow；
- timeout、平台和 extractor 前置条件；
- fixture provenance 和许可证说明。

Schema 必须可由 Python V1 和 TypeScript V2 共同读取。权威数据使用 JSON/YAML manifest，不依赖目录名或测试代码中的硬编码列表。

### Fixture 要求

- 保留现有三个语言用例，避免无理由重写 reference query。
- 每个 case 增加修复版本或等价负样本。
- vulnerable 必须命中；fixed/negative 必须满足明确结果上限，默认期望为 0。
- 不能只断言 `results` 非空；应校验结果数量边界、rule id、location、code flow 以及 manifest 中定义的语义期望。
- CodeQL 数据库继续在临时目录创建，不提交数据库二进制产物。
- 建库和分析命令使用参数数组、timeout，并记录 CodeQL/extractor 版本。

### Baseline artifact

实现确定性的 baseline runner，产出版本化 JSON 报告，至少记录：

- case/schema/tool version；
- CodeQL CLI 与 extractor 信息；
- vulnerable/fixed database create 状态与耗时；
- reference query compile/analyze 状态；
- result count、code-flow count、期望匹配结果；
- failure/error classification；
- 测试运行时间和平台信息。

先建立 reference-query truth baseline。需要真实 LLM key 的 V1 Agent 生成质量基线应作为单独、显式的可选层，不得伪装成普通 CI 已验证项，也不得读取或输出用户密钥。

### M1 不做

- 不实现 V2 LLM query generation。
- 不实现 query repair loop、Partial Flow 或 variant expansion。
- 不选择并实现 M2 首门语言端到端原型。
- 不修改 accepted 决策。
- 不把临时数据库、SARIF、BQRS、node_modules 或模型原始输出提交到仓库。

### Gate B 验收

- 三个 case 的 vulnerable/fixed 对照均通过真实 CodeQL。
- manifest/schema 校验和错误 case 测试通过。
- baseline report 可重复生成；不稳定字段被隔离，语义结果可比较。
- V1 现有测试无回归：

```text
uv run pytest -m "not real_codeql and not real_llm" -q
uv run pytest -m real_codeql -q
```

- V2 全套验证继续通过。
- `git diff --check` 通过，并额外检查尚未跟踪的新文件 whitespace，因为单独的 `git diff --check` 不会检查 untracked 文件。

## 计划同步

- Gate A 通过后再把 M0 标记为 `completed`。
- Gate B 开始时把“建立 Golden Cases 与 V1 基线”标记为 `in_progress`，完成全部验收后再标记 `completed`。
- 将设计选择和实际验证结果写入 `plan/v2-codeql-agent.md`。
- 只有产生新的架构取舍时才追加 ADR；D-014 继续保持 `proposed`，不要借本轮实现静默改为 accepted。
- 最终报告必须区分：已实现、真实验证、仅 fake 验证、跳过项、残余风险和下一项用户决策。

下一项需要用户明确决定的是 M2 首门语言。M1 可以继续维护 Java、Python、C/C++ 三个 truth fixtures，但不得借 M1 自动决定 M2 语言。
