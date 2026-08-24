# V2 架构图图稿说明

## User Goal

用一张可编辑的 draw.io 架构总览说明 V2 如何把“漏洞描述/补丁 + CodeQL 数据库”转化为经过编译、执行、断流诊断和样本验证的变体查询包，并明确 Pi Extension 与可复用 Core 的边界。

## Source Inventory

- `plan/v2-codeql-agent.md`：V2 目标、输入输出、工作流、运行产物、Pi 使用形态和强壮性要求。
- `plan/decisions.md`：Pi-first 但不 Pi-only、TypeScript、Ports/Adapters、权限审批、同仓隔离开发等架构决策。
- `plan/research/pi-extension-ecosystem.md`：成熟 Pi 扩展的注册、聚合工具、宿主 Agent Loop 复用和测试分层模式。
- 当前仓库的 V1 Python 实现：作为迁移期基线和 Golden Cases 来源，不在图中展开内部细节。

## Requirement Traceability

| Requirement | Diagram evidence |
| --- | --- |
| Pi-first, but not Pi-only | Pi Host / Pi Extension 与 CLI、CI、Other Agents 两条入口共同连接 Core |
| Core 与宿主解耦 | Core 卡片标注 Domain + Workflow Controller + Ports；无 Pi 依赖方向 |
| CodeQL 生成与验证闭环 | Core → CodeQL Runner → CodeQL Database 的执行链，以及 Artifact / Quality Gates |
| 安全建库需审批 | Sandbox & Policy 以虚线控制连接 Runner，并标注 bootstrap / approval |
| 强壮性 | Core 卡片包含 cancel、timeout、retry、resume、atomic run state |
| V1 平滑迁移 | Shared Golden Cases / V1 Baseline 作为回归输入连接 Quality Gates |

## Semantic Model

### Zones

1. **入口与宿主**：Pi Host、Pi Extension、CLI/CI/Other Agents。
2. **确定性核心**：Contracts、Core Workflow Controller、Domain/Ports。
3. **执行适配**：CodeQL Runner、CodeQL CLI/LSP、CodeQL Database / Source。
4. **治理与产物**：Sandbox & Policy、Run State / Evidence / Query Pack、Golden Cases / Quality Gates。

### Primary directed edges

1. Pi Host → Pi Extension：session context / user intent。
2. Pi Extension → Core：aggregate tools / commands / approvals。
3. CLI/CI/Other Agents → Core：same application API。
4. Core → CodeQL Runner：typed ports / workflow stages。
5. CodeQL Runner → CodeQL CLI/LSP：isolated process execution。
6. CodeQL CLI/LSP → CodeQL Database / Source：database build, compile, run, partial flow。
7. Core → Run State / Evidence / Query Pack：checkpoint, trace, SARIF, manifest。
8. Golden Cases / V1 Baseline → Quality Gates：regression and differential validation。
9. Sandbox & Policy - -→ CodeQL Runner：approval, path boundary, network/build policy。

### Canonical flow to keep visually dominant

`Pi / CLI / CI → Core → CodeQL Runner → CodeQL CLI/LSP → Database → Evidence / Query Pack`

## Style Contract

- Canvas：16:9-ish landscape, light neutral background, generous whitespace, left-to-right flow。
- Typography：Aptos/Arial fallback；标题 24px，分区 14px，节点 13px，边标签 11px。
- Palette：入口蓝 `#DBEAFE` / `#1D4ED8`；核心紫 `#EDE9FE` / `#6D28D9`；运行时绿 `#DCFCE7` / `#15803D`；CodeQL 橙 `#FFEDD5` / `#C2410C`；产物灰 `#F1F5F9` / `#475569`；策略红 `#FEE2E2` / `#B91C1C`。
- Containers：白色卡片、12px 圆角、轻阴影、深灰文字；治理边界使用浅红虚线。
- Edges：实线表示调用/数据流，虚线表示控制或策略，点划线表示验证/回归；所有边有清晰箭头和短语义标签。
- 不使用外部 raster 图片；保持 XML 可编辑、可搜索、可审阅。

## Open Assumptions

- 图展示的是 V2 目标架构，不承诺当前代码已经实现全部 TypeScript 包。
- `@earendil-works/pi-agent-core` 仅为独立 CLI 无头模式候选；Pi Extension 复用宿主 Agent Loop，因此图中不画嵌套 Agent。
- CodeQL Database 既可以预先存在，也可以通过受治理的 bootstrap 流程生成；图中只表达入口与策略边界，不展开语言构建命令。
- Query Pack、SARIF、Evidence 和 Trace 统一归档到每个 `run-id` 下，具体目录布局仍以实现阶段契约为准。
