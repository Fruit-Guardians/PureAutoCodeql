# Project Plan

本目录是 PureAutoCodeQL 重构与 V2 演进计划的版本化事实源。会话中的方案、决策和里程碑只有写入本目录后，才视为进入项目计划。

## 当前主计划

- [V2 CodeQL Agent](./v2-codeql-agent.md)：基于 TypeScript 与 Pi Agent Core 的 CodeQL 专用 V2 候选方案。
- [架构决策记录](./decisions.md)：记录候选、已接受、已否决和被替代的关键决策。
- [Pi Extension 社区调研](./research/pi-extension-ecosystem.md)：成熟扩展的结构、运行、权限、测试与发布模式。
- [V2 实施 Agent 启动提示词](./implementation-agent-prompt.md)：用于启动 M0 工程基座实施的完整任务说明。
- [M0 锁收尾与 M1 基线提示词](./m0-lock-m1-baseline-agent-prompt.md)：修复跨进程锁所有权竞争，并在通过 M0 闸门后建立 Golden Cases/V1 基线。
- [M2 Python 查询生成闭环提示词](./m2-python-query-generation-agent-prompt.md)：在 M0/M1 基座上实现 Python 单语言的 Pi 生成、Core 验证、差分验收和 Query Pack 闭环。
- [M2.1 验收可信化计划](./m2-1-acceptance-hardening.md)：加固并发状态、Source/Sink 语义、Golden 隔离、Query Pack 自复现和 Pi 取消后，再执行真实模型五次验收。
- [M2.1 R8 Case Admission 收口计划](./m2-1-r8-admission-hardening.md)：修复 case fingerprint 策略绕过、第三次失败停止信号、strict 路径误匹配和 metadata/compile 诊断缺口。
- [M2.2 Case Bootstrap 新功能计划](./m2-2-case-bootstrap.md)：从漏洞描述/补丁和源码目录生成 PreparedCase；数据库缺失时执行“检测—计划—审批—建库—验证”。
- [M3 多语言 CodeQL 查询合成](./m3-multilanguage-query-synthesis.md)：以真实 QL 的 compile、命中、差分和 Query Pack replay 为准，首批完整支持 Python、JavaScript/TypeScript、Java/Kotlin 与 C/C++。
- [M3 CodeQL QL Language Server 集成](./m3-codeql-lsp-integration.md)：无 VS Code 依赖的 headless TypeScript service，以单个多 workspace 长驻 server 提供 diagnostics、definition、hover、completion 和 Agent draft 修订闭环。
- [M4 Pi 真实 QL 链路成功](./m4-evidence-driven-autonomous-query-synthesis.md)：项目、漏洞和数据库交给 Pi，最终生成并验证正确的 Source→Sink QL 链子。
- [Pi Native kohya_ss 真实失败基线](./m2-pi-native-real-failure-kohya.md)：记录真实模型两次 workflow、六个失败候选、预算绕过和 Python Query Draft/Repair Brief 修复计划。
- [V2 论文风格架构图](./v2-architecture-paper/v2-architecture.drawio)：参考用户提供的论文插图风格，表达输入、两阶段流程、反馈回路和 Pi/CLI 复用边界。

## 维护规则

1. 新讨论先写为 `proposed`，达成明确共识后改为 `accepted`。
2. 已接受的决策不静默覆盖；变化通过新决策标记原决策为 `superseded`。
3. 主计划必须同步维护目标、非目标、阶段、验收标准、风险和未决问题。
4. 实现进度只使用 `pending`、`in_progress`、`blocked`、`completed` 四种状态。
5. 每次实质性计划变更都更新文档顶部的“最后更新”日期，并写入变更记录。
