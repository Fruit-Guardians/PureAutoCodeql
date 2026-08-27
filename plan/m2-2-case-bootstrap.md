# M2.2 Case Bootstrap 新功能计划

- 状态：`proposed`
- 日期：2026-08-24
- 依赖：M2.1 Gate C1 的状态一致性与 Gate C5 的取消语义
- 模型依赖：无；真实模型生成仍等待获准 API 与密钥
- 优先级：暂缓，先实施 M3 多语言 QL 合成；已有数据库仍是当前主输入

## 一句话目标

让用户从“漏洞描述或补丁 + 源码目录”直接进入结构化 CodeQL 工作流；已有数据库就检查并绑定，没有数据库就生成可审查、可批准、可取消的建库计划。

## 用户实际体验

### 已有数据库

1. 用户在 Pi 中提供漏洞描述或补丁、源码目录和 CodeQL 数据库。
2. `codeql_workflow prepare` 解析 patch，提取 changed files、hunks、旧/新行号和候选符号。
3. 系统只读检查数据库语言、版本、canonical path 和 workspace 边界。
4. 返回 `PreparedCase`：结构化证据、已确认字段、未解决字段和可直接进入 M2 workflow 的 draft spec。
5. Pi 宿主 Agent 只补充需要推理的漏洞语义，不再要求用户手写完整 JSON。

### 没有数据库

1. prepare 发现数据库缺失，自动进入 `codeql_database plan`。
2. 系统检查 CodeQL CLI、extractor、源码语言、source root、目标输出目录和可用 build mode。
3. 返回精确 argv、风险、预计写入、网络/构建行为和 plan digest，不立即执行。
4. Pi 必须通过 `ctx.ui.confirm` 展示计划并获得用户确认；CLI 必须显式传入匹配的 `--approve <plan-digest>`。
5. Core 执行获批 plan，支持超时、取消、子进程清理、checkpoint 和恢复。
6. 创建后立即执行正式 `resolve database --format=json` 验证；只有有效数据库才能回到 PreparedCase。

## 首版范围

1. 解析标准 unified diff，包括新增、删除、重命名和多文件 patch。
2. 漏洞描述与 patch 至少提供一种；两者同时存在时分别保留 provenance。
3. 数据库存在时完成 inspect、语言匹配和绑定。
4. 数据库缺失时生成版本化 `DatabaseBuildPlan`。
5. 自动执行仅限安装的 CodeQL CLI 明确支持的 `build-mode=none`，且不运行目标项目构建命令。
6. `autobuild`、`manual` 或用户自定义 command 首版只生成计划并标为 `requires_isolated_build`，不执行。
7. Database Bootstrap 是独立能力；即使能创建其他语言数据库，M2 Query Workflow 仍只接受 Python，不借此宣称第二门查询语言完成。

## 新契约

### `CaseInput`

- vulnerability description 或 patch 至少一个；
- patch 可使用受限大小的 inline text，或 workspace 内文件路径；
- source root、可选 database path、可选 language hint；
- input provenance、workspace root 和创建时间。

### `PatchEvidence`

- patch digest、文件状态、old/new path；
- 每个 hunk 的 old/new 行号范围；
- 新增与删除行的有界摘要；
- 可确定提取的函数/类符号；
- 解析 warning，不将猜测写成事实。

### `DatabaseBuildPlan`

- plan id、plan digest、language、source root、database output；
- CodeQL executable/version、extractor 和 build mode；
- `shell: false` 的 argv 数组；
- 预计读取/写入范围、是否联网、是否运行项目代码；
- approval policy、prerequisites、timeout 和当前状态；
- 创建、批准、执行、取消、验证的时间与错误记录。

### `PreparedCase`

- CaseInput 与 PatchEvidence 引用；
- 已验证 database manifest；
- draft VulnerabilitySpec；
- `confirmed_fields`、`unresolved_fields` 和 warnings；
- 可以进入 query workflow 的明确布尔值。

## 工具与 CLI

保持三个聚合工具，不增加第四个公开工具：

- `codeql_database` 增加 `plan | create | status | cancel`。
- `codeql_workflow` 增加 `prepare`；现有 `start | status | finalize` 保持。
- `codeql_query` 继续只负责候选 verify。

对应确定性 CLI：

```text
pure-auto-codeql case prepare --description-file ... --patch ... --source-root ... [--database ...]
pure-auto-codeql database plan --source-root ... --language ... --output ...
pure-auto-codeql database create --plan <plan-id> --approve <plan-digest>
pure-auto-codeql database status <run-id>
pure-auto-codeql database cancel <run-id>
```

Pi Extension 的确认对话框必须展示最终 argv、source root、输出路径、build mode、联网状态和“是否执行项目代码”。取消确认不得调用 Core create。

## 安全边界

1. 所有输入路径先 canonicalize，并限制在获准 workspace；数据库输出不能位于 source root 内。
2. create 只执行由 Core 从已验证 plan 重建的 argv，不接受 Agent 提交的任意 shell string。
3. plan digest 绑定所有安全相关字段；批准后任何字段变化都使批准失效。
4. 显式指定 language，清理 GitHub token 等非必要环境，防止 CLI 自动联网探测语言。
5. `build-mode=none` 记录 `executes_project_code=false`；其他模式不得沿用该批准。
6. 不使用 `--overwrite` 覆盖未知目录；目标已存在时只允许检查、选择新目录或对系统自己创建且可证明所有权的失败产物执行恢复。
7. stdout/stderr 有界、脱敏并写入 artifact；错误返回领域分类和 runId。
8. create 使用独立 workflow lease，支持 AbortSignal、超时和完整进程树清理。

## 实施阶段

### B1：Case Intake

- Contracts：CaseInput、PatchEvidence、PreparedCase。
- 纯函数 unified-diff parser 与大小/路径限制。
- `workflow prepare` 和 CLI `case prepare`。
- 已有数据库 inspect 后生成 draft spec。

### B2：Database Plan

- 语言/CodeQL 能力检测和 `DatabaseBuildPlan`。
- 精确 argv、风险说明、plan digest 与 artifact。
- Pi/CLI 展示计划，但不执行。

### B3：Approved Create

- Pi `ctx.ui.confirm` 与 CLI digest approval。
- `build-mode=none` 执行、取消、超时、恢复。
- 创建后的正式 database resolve/validate。

### B4：Workflow Handoff

- 成功数据库自动绑定回 PreparedCase。
- 从 PreparedCase 创建 M2 run，不重复解析 patch 或检查数据库。
- Pi 退出/reload 后通过 runId 恢复 prepare/build/handoff 状态。

## 验收标准

1. Python fixture 在没有数据库时可完成 prepare → plan → approve → create → validate → workflow handoff。
2. 已有数据库路径只走只读 inspect，不生成多余数据库。
3. 用户拒绝 Pi 确认时没有 CodeQL create 进程和文件写入。
4. 篡改 plan 的 language、source root、output、build mode 或 argv 后，digest approval 失效。
5. source root 外路径、source root 内数据库输出、symlink 越界和未知现有目录均被拒绝。
6. fake backend 覆盖 approve、reject、timeout、cancel、crash、partial database 和恢复。
7. 隔离临时目录中的真实 CodeQL `build-mode=none` 建库通过，并由 `resolve database --format=json` 识别正确语言。
8. Pi 与 CLI 复用同一 Application API，得到等价 plan、manifest 和 PreparedCase。
9. Core 生产依赖仍不包含 Pi、Node 文件系统或模型 SDK。

## 与真实模型验收的关系

- M2.1 Gate C1-C5 和 M2.2 可以在没有 API/key 时完成。
- 获得 API/key 后，先将密钥放入环境变量或本地 secret 配置，不写入仓库、plan、artifact 或日志。
- 随后冻结 evaluator、模型和参数，执行 M2.1 Gate C6 的五次 counted Golden。
- Case Bootstrap 的成功不能替代 4/5 查询生成门槛，两类结果分别记录。

## Definition of Done

1. 用户不需要手写完整 VulnerabilitySpec JSON 即可得到 PreparedCase。
2. 无数据库时可以安全完成 Python `build-mode=none` 的计划、审批、创建和验证。
3. 任意执行都能被取消、恢复和审计，且不会隐式运行目标项目构建脚本。
4. Pi、CLI 和 Core 边界保持解耦，三个聚合工具公开面不膨胀。
5. 全量 V1/V2 回归通过，真实与 fake 验证分开记录。
