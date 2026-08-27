# M3：多语言 CodeQL 查询合成

- 状态：`in_progress`
- 日期：2026-08-24
- 产品方向：`accepted`
- 前置基线：M2 Python compile/analyze/differential/Query Pack 主链路
- 核心要求：不是“Schema 支持多语言”，而是能为真实漏洞写出可编译、可命中、可差分验证的 QL 查询

## 一句话目标

用户提供漏洞描述或补丁以及对应 CodeQL 数据库，系统在最多三个候选内，为 Python、JavaScript/TypeScript、Java/Kotlin、C/C++ 生成通过真实数据库验证的 CodeQL path query 和可复用 Query Pack。

## 产品成功标准

M3 的完成依据只有最终 QL 结果，不以新增 package、接口或语言枚举作为完成证据：

1. 生成的 `.ql` 能通过当前 CodeQL CLI 和对应 `*-all` pack 编译。
2. vulnerable database 命中预期 Source→Sink，并产生可解释 code flow。
3. fixed database 为 0，或者满足 manifest 中明确接受的上限。
4. 最终查询在脱离 Agent、脱离原 run 目录后仍可由 CLI 重放。
5. 成功查询被输出为正常 CodeQL Query Pack，而不是只能在 Pi 会话里使用的一次性文本。

## 语言范围与顺序

本机 CodeQL CLI 2.26.1 已安装 Python、JavaScript、Java、C/C++、Go、C#、Ruby、Rust、Swift 等 extractor。M3 不同时浅做全部语言，而以完整闭环分批交付。

| 批次 | 语言 | 本机 pack | M3 目标 | 原因 |
| --- | --- | --- | --- | --- |
| A | Python | `codeql/python-all` 7.2.1 | 提升真实生成成功率并作为通用框架基线 | 已有 M2 workflow、真实 kohya case 和 Golden |
| A | JavaScript/TypeScript | `codeql/javascript-all` 2.8.1 | 第二门完整语言 | `build-mode=none` 友好，JS/TS 共用官方库与模块化 data flow，真实漏洞类型丰富 |
| B | Java/Kotlin | `codeql/java-all` 9.2.1 | 第三门完整语言 | V1 已有能力和 Java path traversal Golden；Java/Kotlin 共用 CodeQL language family |
| B | C/C++ | `codeql/cpp-all` 12.0.0 | 第四门完整语言 | V1 已有能力和 C buffer overflow Golden；可验证指针/indirection 等语言差异 |
| C | Go | `codeql/go-all` 7.2.1 | M3.1 候选 | 官方模块化 data flow 成熟，服务端漏洞价值高 |
| C | C# | `codeql/csharp-all` 7.1.0 | M3.1 候选 | 企业 Web/桌面生态价值高，但当前仓库没有 Golden 基线 |
| 后续 | Ruby、Rust、Swift、Actions | 已安装 | 不在 M3 首版声明支持 | 先建立对应 Golden 和语言能力包再进入产品支持矩阵 |

“支持某语言”必须意味着该语言至少有 renderer、能力包、诊断映射、vulnerable/fixed Golden、Pi/CLI workflow 和真实 CodeQL replay；仅能 inspect 数据库不算支持。

## 为什么当前 Python 做法不能直接复制

各语言虽然都逐步采用 `DataFlow::ConfigSig` 和模块化 global data flow，但以下内容不同：

- import、pack dependency 和标准库命名；
- Source/Sink 对应的 AST/data-flow 节点类型；
- API、函数、方法、构造器、参数和属性访问的匹配方式；
- additional flow、barrier、sanitizer 和 framework model；
- C/C++ 的 pointer/indirection、Java 的 callable/type、JS/TS 的 property/module/type tracking；
- 建库模式、SARIF 路径和常见编译诊断。

因此 M3 使用统一 Query Intent 加独立 Language Pack，不使用一个充满语言分支的全局 renderer，也不让模型自由输出整份 QL。

## 目标架构

```text
漏洞描述 / Patch / Source Context / CodeQL DB
                    │
                    ▼
              PreparedEvidence
                    │
         ┌──────────┴──────────┐
         ▼                     ▼
  Source/Sink Probe       Capability Retrieval
         └──────────┬──────────┘
                    ▼
              TaintQueryIntent
                    │
                    ▼
          LanguagePack Registry
       Python / JS / Java / C++
                    │
                    ▼
        deterministic QL renderer
                    │
                    ▼
 LSP diagnose → CLI compile → probe/run → partial-flow evidence → bounded repair
                    │
                    ▼
 vulnerable/fixed differential → Query Pack
```

### Core 中立契约

新增语言无关、版本化的 `TaintQueryIntent`：

- language family、CWE、query kind；
- Source matcher、Sink matcher；
- `value | taint` flow mode；
- 可选 barrier、sanitizer、additional flow step；
- file/symbol/location constraints；
- exact/variant 范围；
- 证据引用与生成 rationale。

公共 matcher 只表达稳定语义，例如：

- parameter、return value、environment/config input；
- function/method/constructor call argument；
- property/index access；
- module/package/type/member identity；
- file、symbol、line 范围。

无法用公共 matcher 表达的能力进入语言包的判别联合类型；不允许在通用契约中堆积任意 QL string。

### `QueryLanguagePack` Port

每个语言包实现相同 Port：

- language id、aliases、extractor id 和 pack dependency；
- 支持的 query kind、flow mode 和 matcher capability；
- `renderProbe(intent)`：生成 Source/Sink/局部流探针；
- `renderPathQuery(intent)`：生成固定 metadata、imports、Config、PathGraph 和 select；
- `validateIntent(intent)`：在运行 CodeQL 前拒绝不可能的组合；
- `mapDiagnostics(codeqlJson)`：把编译/API 错误映射为可修订字段；
- `normalizeEvidence(sarif)`：统一 Source/Sink path evidence；
- `packManifest()`：生成正确 qlpack dependency 和版本记录。

Core 只依赖 Port；`language-python`、`language-javascript`、`language-java`、`language-cpp` 作为 adapters 注入。Pi、CLI 和 workflow 不出现语言专用业务分支。

## 让 QL 真正写成功的生成流程

### S1：先定位，不直接写最终 Query

系统先根据 patch、源码位置和数据库执行小型 probe query：

1. 确认 Source 对应的 CodeQL node/API 表达式；
2. 确认 Sink、危险参数下标和调用目标；
3. 确认文件、符号和行号能在数据库中解析；
4. 必要时测试 local flow、global value flow 和 taint flow；
5. 将实际节点类型和命中位置写入 `ProbeEvidence`。

Agent 只能基于已验证的 probe evidence 生成最终 intent，避免凭记忆猜 `CallNode`、`getNode()` 或 API 名。

### S2：模型生成 Intent，renderer 生成 QL

模型负责真正需要推理的部分：

- 哪个输入是 Source；
- 哪个危险操作及参数是 Sink；
- 使用 value flow 还是 taint tracking；
- 是否需要 barrier/additional step；
- exact query 应保留哪些约束，variant query 应放宽哪些约束。

Language Pack 固定生成：

- QLDoc metadata、合法 `@id`、`@kind` 和 tags；
- imports、module signature、Flow alias、PathGraph；
- Source/Sink matcher 的语言 API；
- select envelope、message placeholders；
- qlpack dependency。

### S3：三候选不是三次盲重写

每个 case 最多三个候选，角色固定：

1. `exact`：绑定已知文件/符号/位置，首先证明漏洞可被复现。
2. `semantic`：保留 API/类型/参数语义，移除不必要的位置过拟合，形成变体查询。
3. `repair`：只根据 compile、probe 或 partial-flow 证据修复失败字段。

第三个候选之后停止。不得通过重建 workflow 获得新预算；但该预算机制是生成闭环的保护措施，不再作为独立版本的中心目标。

### S4：证据驱动的自动修订

失败分类直接映射到 intent 字段：

- `compile_api_mismatch`：Language Pack/API capability 选择错误；
- `source_probe_empty`：Source matcher 错误；
- `sink_probe_empty`：Sink matcher或参数下标错误；
- `local_flow_only`：全局配置或 callable boundary 缺失；
- `partial_flow_break`：需要 summary/additional step/model pack；
- `vulnerable_empty`：语义或范围过窄；
- `fixed_false_positive`：variant 范围过宽或 barrier 缺失；
- `wrong_flow_endpoint`：命中了其他同类 API，而非目标漏洞路径。

Repair Brief 必须给出“修改 intent 哪个字段”和对应 probe/compile 证据，而不是把完整 stderr 再交给模型猜。

## 编译验证的语言能力包

每个语言包维护一组小而可信的 capabilities，而不是把长篇文档塞进 prompt：

- Source：HTTP/CLI/environment/file/config/database 等常见输入；
- Sink：command、SQL、path/file、SSRF、XSS/template、deserialization 等；
- Node matcher：参数、调用、构造器、方法、属性、索引；
- Flow：value、taint、additional step、barrier/sanitizer；
- Diagnostic fixes：当前 pack 常见类型/谓词/import 错误。

每个 capability 必须包含：

- 稳定 id、适用语言和 pack version range；
- 结构化 matcher/intent 片段；
- renderer 预期片段；
- 至少一个 positive compile fixture；
- 必要时一个 negative fixture；
- 来源和最后验证的 CodeQL/pack 版本。

启动时检查本机 pack version。版本未验证时允许 probe/compile，但不能把 capability 标为稳定，也不能静默声称语言完成。

## 各语言首批能力

### Python

- 保留 new DataFlow API renderer；
- 补齐 parameter、environment、Flask/Django request、filesystem、subprocess、SQL、URL/request 等 matcher；
- 把现有 Python knowledge base 中经过真实 compile 的部分迁移为 capability fixtures；
- kohya_ss 作为真实项目生成回归，而不只是手写候选回归。

### JavaScript/TypeScript

- 使用 `import javascript` 和模块化 `DataFlow::ConfigSig`；
- 首批覆盖 Express/Koa request、process/env/argv、child_process、fs/path、HTTP client、SQL 和 DOM/XSS；
- 支持 module member、method/property call、promise/callback 常见流；
- TypeScript 复用 JS data flow，同时增加 type/symbol constraint。

### Java/Kotlin

- 使用 Java/Kotlin 共用 language family 和 `codeql/java-all`；
- 首批覆盖 Servlet/Spring request、environment/config、File/Path、ProcessBuilder/Runtime.exec、JDBC、HTTP client 和反序列化；
- matcher 支持 package/type/method/constructor/signature；
- Java path traversal Golden 先实现 exact→variant，再增加真实项目案例。

### C/C++

- 使用 modular C/C++ data flow；
- matcher 明确区分 expression、parameter、pointer 和 indirection；
- 首批覆盖 argv/environment、buffer index/copy、command execution、path/file 和 allocation size；
- 对 buffer/size 类问题允许组合 range/guards，而不是所有漏洞都强行套 taint path；
- C buffer overflow Golden 先实现 exact→variant，再增加真实项目案例。

## Golden 与真实项目基准

### M3 首版数据集

目标建立 20 个 vulnerable/fixed cases，每门首发语言 5 个：

| 语言 | 首批类别 |
| --- | --- |
| Python | command injection、path traversal、SQL injection、SSRF、unsafe deserialization |
| JavaScript/TypeScript | command injection、path traversal、SQL injection、SSRF、XSS/template injection |
| Java/Kotlin | path traversal、command injection、SQL injection、SSRF、unsafe deserialization |
| C/C++ | buffer overflow/index、unsafe copy、command injection、path traversal、allocation/size error |

每个 case 必须有：

- vulnerable/fixed database；
- 精确 Source/Sink 或适合非 taint query 的 semantic oracle；
- reference query，仅供 evaluator 最终判定，不进入 generator 上下文；
- 至少一个会编译但命中错误路径的 hard negative；
- build mode、CodeQL/extractor/pack version 和 provenance。

### 量化门槛

静态 renderer/capability 质量门：

- 所有固定 skeleton compile：100%；
- capability positive fixtures compile：100%；
- metadata、pack dependency 和 Query Pack replay：100%。

真实生成质量门：

- 第一候选 compile rate：至少 80%；
- 三候选内 compile rate：至少 95%；
- 三候选内 exact differential success：总计至少 16/20，且每门语言至少 4/5；
- 成功 case 的 Source/Sink semantic match：100%；
- 成功 case 的 relocated model-free replay：100%；
- fixed false positive 不允许被计为成功。

真实模型五次 Python Golden 仍保留，但升级为 20-case 多语言 benchmark 的一部分；不能再用单个 Python case 代表整体生成能力。

## 实施阶段

### G0：把 Python 特例抽成 Language Port

- 将 contracts 中的 Python literal、固定 `python-all` qlpack 和 renderer 迁移到 `QueryLanguagePack`。
- 建立 `TaintQueryIntent`、ProbeEvidence、LanguageCapability contracts。
- 修复会直接破坏生成循环的最小问题：case 预算不能被策略字段重置、第三次失败返回 stop、strict path 禁止 basename fallback。
- 保证现有 Python/kohya/CLI/Pi 回归不退化。

G0 是多语言生成的内部前置步骤，不作为下一版的产品卖点，也不继续扩展为独立基础设施里程碑。

### G1：Python 成功率引擎

- Source/Sink probe queries；
- 接入 V2 headless CodeQL QL Language Service，提供 diagnostics/definition/hover/completion 和独立 draft revision loop；CLI compile 继续作为权威 gate，LSP 故障自动降级；
- compile JSON 作为 CLI fallback 和最终验收证据；
- exact→semantic→repair 三候选策略；
- Python capability pack 与 5-case benchmark；
- 在真实模型可用前，以确定性 intent fixtures 验证 renderer；有 key 后测实际生成率。

### G2：JavaScript/TypeScript 完整闭环

- JS/TS Language Pack、renderer、probe 和诊断映射；
- 5 个 vulnerable/fixed Golden；
- Pi/CLI 同一 workflow；
- JS/TS Query Pack 独立 replay。

### G3：Java/Kotlin 与 C/C++ 完整闭环

- 分别实现 Language Pack，不共享语言专用 AST/API 代码；
- 复用现有 Java/C Golden，再各补足到 5 个 cases；
- 处理 Java callable/type 和 C/C++ pointer/range 特性；
- 完成四语言 20-case benchmark。

### G4：产品化输出

成功 case 输出：

```text
query-pack/
├── exact.ql                 # 必须复现已知漏洞
├── variant.ql               # 必须通过额外正负样本才标记 validated
├── exploratory.ql           # 可选，不冒充验证结果
├── qlpack.yml
├── query-help.md
├── intent.json
├── probe-evidence.json
├── verification.json
├── results/
│   ├── vulnerable.sarif
│   └── fixed.sarif
└── REPRODUCE.md
```

Pi 默认只展示简短结果：语言、最终 query、compile、vulnerable/fixed、flow、pack 路径；完整 probe/repair 日志放入 artifacts。

## Pi、CLI 与 CI 使用方式

继续保持三个聚合工具，不按语言增加工具数量：

- `codeql_database`：inspect/validate 数据库并识别 language family；
- `codeql_workflow`：prepare/start/status/finalize；
- `codeql_query`：提交语言判别的 structured intent/candidate 并 verify。

Pi 从数据库 manifest 自动选择 Language Pack。CLI/CI 可以直接提交同一 intent，或者重放最终 Query Pack。新增语言不改变用户命令，只改变可接受的数据库语言和产出能力。

## 与现有计划的关系

1. M2 继续作为 Python 单语言基线，状态保持 `in_progress`，直到真实生成结果达到门槛。
2. R8 不再作为下一版主目标；其中直接影响生成正确性的三项修复合并到 M3 G0，其余强壮性工作按实际阻塞处理。
3. M2.2 Case Bootstrap 暂缓。M3 仍以“用户提供数据库”为主输入，优先把 QL 写成功、把语言做深；建库引导不应抢占生成主线。
4. 用户提供 API/key 后，优先执行 G1 Python 和 G2 JS/TS 的真实生成 benchmark，不先扩建 UI 或数据库创建功能。
5. “Pi-first，但不 Pi-only”保持不变：Language Pack、intent、renderer、runner 和 benchmark 都位于可被 CLI/CI 复用的层。
6. LSP 是 M3 生成成功率引擎的正式组成，不是 Pi UI 特性；详细设计与验收见 [M3 CodeQL QL Language Server 集成](./m3-codeql-lsp-integration.md)。

## Definition of Done

M3 首版只有在以下条件全部满足时完成：

1. Python、JavaScript/TypeScript、Java/Kotlin、C/C++ 四个 Language Pack 均完成独立 renderer、probe、诊断和 pack dependency。
2. 四门语言的 20-case benchmark 达到三候选内至少 16/20 differential success，且每门至少 4/5。
3. 所有被计为成功的查询 compile、Source/Sink/semantic oracle、fixed policy 和 relocated replay 全部通过。
4. Pi 与 CLI 对同一 case 使用同一 Application API，得到等价 query、verification 和 Query Pack。
5. raw LLM 文本、fake backend、reference query 或手写候选都不能被计入真实生成成功率。
6. 主计划和 README 明确列出每门语言的 `experimental | generated | differential | variant_validated` 支持等级，不使用笼统的“支持多语言”。

## 本轮实现记录（2026-08-24）

- G0/G1 已开始：新增语言无关 `LanguageFamily`、`TaintQueryIntent`、`ProbeEvidence`、`LanguageCapability` 和 `TaintQueryCandidate` 契约；Core 注册独立 Python、JavaScript/TypeScript、Java/Kotlin、C/C++ Language Pack。
- renderer 不接受模型提供完整 QL 骨架；各 pack 独立生成 metadata、imports、`ConfigSig`、Flow、PathGraph、select 和对应 `*-all` qlpack dependency。TypeScript/JavaScript、Kotlin/Java、C/C++ 通过 pack alias 复用 language family，但不复用语言专用 matcher 代码。
- 真实 CodeQL 2.26.1 compile gate：四个隔离临时目录中的 intent renderer 均通过 compile；命令为 `npm run test:m3-compile`，临时 QL/qlpack 在仓库外创建并清理。
- 现有 workflow/CLI 已能按 spec/candidate language 选择 qlpack；JavaScript structured intent 的 Core workflow fake differential 回归已通过。
- 当前 Language Pack 支持等级：Python、JavaScript/TypeScript、Java/Kotlin、C/C++ 均为 `differential`（每门 5/5 个确定性 structured-intent Golden 通过真实 vulnerable/fixed、strict endpoint 和 relocated replay）；尚未声明 `variant_validated`。这不等同于 LLM 生成成功率，真实模型 first-candidate/three-candidate benchmark 仍待执行。
- 真实 probe 验证：使用外部 kohya_ss vulnerable CodeQL 数据库（CodeQL 2.26.1、Python extractor），`parameter(images_dir)` Source probe 与 `subprocess.run` Sink probe 均完成 compile/analyze，返回 `ProbeEvidence.status=passed`，并解析出真实源码位置；临时 run/artifact 已清理。
- 本轮新增操作面：Pi `codeql_query` 支持 `action=probe|verify`；CLI 支持 `query probe <run-id> --intent <json-file>`。probe 只产生证据，不把“发现节点”冒充 vulnerable/fixed differential 成功。
- 新增 `v2/test/m3-golden-real.mjs`：复用权威 `test/golden/manifest.json`，但只提交结构化 intent，不读取 reference query；在系统临时目录创建四门语言的 vulnerable/fixed 数据库，执行 probe、renderer query、严格 Source/Sink endpoint 验真，并把成功 Query Pack 复制到新目录后由 CLI 重放。当前 20/20 通过（每门 5/5），每例为 1 vulnerable result/1 flow、fixed 0、CLI replay 通过；Java Golden 的 sink 位置由真实 flow 校正为 `PathTraversal.java:6`。
- Golden 覆盖已达到每门 5 个 case：Python command/path/SQL/SSRF/unsafe deserialization；JavaScript command/path/code injection/file write/SSRF；Java path/command/SQL/SSRF/file write；C/C++ buffer overflow/command/popen command/path/allocation size。20 个 case 的真实 probe、双库 differential、严格 endpoint 和 relocation replay 全部通过。
- V1 `test/golden/baseline.json` 已按 20-case manifest 重建，reference-query truth 的 runtime/semantic 报告均 `all_passed=true`；`uv run pytest -m "not real_codeql and not real_llm" -q` 为 142 passed、2 skipped，`uv run pytest -m real_codeql -q` 为 20 passed。V2 `test:m3-compile`、`npm run check`（74/74）、integration（18/18）和 Pi RPC E2E 全部通过。M3 的 deterministic differential gate 已完成，但 hard-negative/variant 和真实模型生成率 benchmark 仍未完成，计划继续保持 `in_progress`。
- 用户确认 V2 必须集成 CodeQL QL Language Server。计划依据官方当前 client/workspace 语义实现无 VS Code 依赖的 headless TypeScript service：一个长驻 server 服务四语言和多个 pack workspace，支持 diagnostics/definition/hover/completion；LSP draft revisions 与三次 CLI candidate budget 分离，CLI compile/analyze 保持权威，故障自动降级。

## 官方技术依据

- [CodeQL language guides](https://codeql.github.com/docs/codeql-language-guides/)
- [JavaScript/TypeScript data flow](https://codeql.github.com/docs/codeql-language-guides/analyzing-data-flow-in-javascript-and-typescript/)
- [Java/Kotlin data flow](https://codeql.github.com/docs/codeql-language-guides/analyzing-data-flow-in-java/)
- [C/C++ data flow](https://codeql.github.com/docs/codeql-language-guides/analyzing-data-flow-in-cpp/)
- [CodeQL query packs](https://docs.github.com/en/code-security/concepts/code-scanning/codeql/query-packs)
- [Writing custom CodeQL queries](https://docs.github.com/en/code-security/how-tos/find-and-fix-code-vulnerabilities/scan-from-the-command-line/write-custom-queries)
- [CodeQL CLI `execute language-server`](https://docs.github.com/en/code-security/reference/code-scanning/codeql/codeql-cli-manual/execute-language-server)
