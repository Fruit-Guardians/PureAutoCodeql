# V2 架构图缺陷日志与最终审查

本文件按 drawio-diagram-builder Skill 维护为 append-only 记录。每轮均覆盖 9 个审查区：层级、对齐、间距、字体、重叠、连线、配色、重复组件、装饰/背景。

## Cycle 1 — 初始 XML 通过预检后的截图

截图：`v2-architecture-cycle1-canvas.png`（canvas-only 裁切证据）
预检：`preflight-1.json`，0 FAIL / 12 WARN。

| 审查区 | 观察 | 严重度 | 处理 |
| --- | --- | --- | --- |
| 层级 | 主链路（Pi → Extension → Core → Runner → DB）清楚；中下层缺少分区标题。 | P1 | 增加 REUSE & GOVERNANCE、VALIDATION & RELEASE 标题。 |
| 对齐 | 顶部五卡和底部三卡基本对齐；主链路间距均匀。 | P2 | 保持。 |
| 间距 | 原始浏览器全页有大块空白；画布裁切后内容占比合格。 | P2 | 预览保留全页，交付 canvas-only 裁切截图。 |
| 字体 | 12 个 `font-box-cavernous` WARN，字号与卡片高度比例偏保守。 | P2 | 保留卡片呼吸感，后续以截图可读性复核。 |
| 重叠 | 预检发现无节点重叠；删除会被竖向边穿过的宽分区标题。 | P1 | 先移除宽标题，后续改为安全位置的短标题。 |
| 连线 | 顶部调用流和底部验证流方向明确；策略边使用虚线。 | P2 | 保持。 |
| 配色 | 蓝/紫/绿/橙/灰/红的语义分层稳定，文本对比度足够。 | P2 | 保持。 |
| 重复组件 | Pi 入口与 CLI 入口视觉样式一致，体现 Pi-only 边界差异。 | P2 | 保持。 |
| 装饰/背景 | 无外部 raster；标题、说明和页脚足够克制。 | P2 | 保持。 |

## Cycle 2 — 分区标题修复后的截图

截图：`v2-architecture-cycle2-full.png`  预检：`preflight-3.json`，0 FAIL / 12 WARN。

| 审查区 | 观察 | 严重度 | 处理 |
| --- | --- | --- | --- |
| 层级 | 两个新增分区标题让治理与验证层次可见。 | P2 | 保持。 |
| 对齐 | 新标题与下方卡片左边界关系合理。 | P2 | 保持。 |
| 间距 | 标题位于连线和卡片之间，没有压缩卡片间距。 | P2 | 保持。 |
| 字体 | `REUSE & GOVERNANCE` 因避让连线，宽度不足导致截断。 | P1 | 把标题移到 x=250 的安全空白区。 |
| 重叠 | `preflight-3.json` 已为 0 FAIL；没有新的碰撞。 | P2 | 保持。 |
| 连线 | 主链路没有穿过节点；策略边仍然从 Sandbox 指向 Runner。 | P2 | 保持。 |
| 配色 | 标题颜色与边标签统一为 slate，未增加噪声。 | P2 | 保持。 |
| 重复组件 | 三个聚合工具仍在同一 Extension 卡片内，不造成节点膨胀。 | P2 | 保持。 |
| 装饰/背景 | 全页预览的右侧空白仍存在，但可通过 canvas-only 证据处理。 | P2 | 使用裁切截图，不改动可编辑源图页面语义。 |

## Cycle 3 — 标题位置修复后的最终截图

截图：`v2-architecture-cycle3-canvas.png`  预检：`preflight-4.json`，0 FAIL / 12 WARN。

| 审查区 | 观察 | 严重度 | 处理 |
| --- | --- | --- | --- |
| 层级 | 入口、执行、治理、验证四个区块可按阅读顺序扫描。 | P2 | 通过。 |
| 对齐 | 顶部执行链、底部产物链和质量门禁边界稳定。 | P2 | 通过。 |
| 间距 | 节点之间留有足够空隙，长边标签没有贴边。 | P2 | 通过。 |
| 字体 | 截图缩放下边标签偏小，但节点标题和关键状态仍可辨；编辑器内可放大。 | P2 | 接受，保留 12 个 WARN 作为已知低风险提示。 |
| 重叠 | `preflight-4.json` 0 FAIL；红队检查未发现 P0/P1 碰撞。 | P0 | 通过。 |
| 连线 | 11 条边均带方向和语义；调用、控制、回归三类线型可区分。 | P0 | 通过。 |
| 配色 | 颜色只承担架构语义，不依赖颜色单独传递信息；策略边同时有虚线。 | P2 | 通过。 |
| 重复组件 | Pi Extension 与 CLI/CI 入口既复用同一 Core 又保留形态差异。 | P2 | 通过。 |
| 装饰/背景 | 无多余图标、无外部图片、页脚说明不抢主链路。 | P2 | 通过。 |

## Red-team audit — 18 checks

| ID | 对抗性检查 | 结果 | 证据 |
| --- | --- | --- | --- |
| R01 | 是否把 Pi 误画成 Core 的依赖？ | PASS | Core 文案明确“不依赖 Pi”。 |
| R02 | 是否暗示 Extension 内部嵌套启动 Agent？ | PASS | Extension 写明“复用宿主 Agent Loop / 不嵌套启动 Agent”。 |
| R03 | CLI/CI 是否能绕过 Pi 直接复用？ | PASS | `CLI / CI / Other Agents → Core`。 |
| R04 | 是否把 CodeQL DB 与 CodeQL Runner 混为一体？ | PASS | Runner 和 DB 为独立节点，有隔离进程边。 |
| R05 | 数据库缺失是否被画成自动任意构建？ | PASS | DB 标注受治理 bootstrap，Sandbox 标注审批。 |
| R06 | 危险操作是否有策略边界？ | PASS | Sandbox & Policy 虚线控制 Runner。 |
| R07 | Core 是否包含不应属于它的 UI 细节？ | PASS | UI/commands/events 仅在 Extension。 |
| R08 | Core 是否包含确定性状态、预算和恢复？ | PASS | Controller 卡片列出预算、重试、cancel、timeout、checkpoint、resume。 |
| R09 | 产物是否可供 CI 使用？ | PASS | Run State & Evidence、Query Pack、SARIF、Quality Gates。 |
| R10 | 是否明确只有高等级验证结果可发布？ | PASS | Quality Gates 标注仅 `variant_validated` 可交付。 |
| R11 | 正负样本和 V1 迁移基线是否可见？ | PASS | Shared Golden Cases / V1 Baseline。 |
| R12 | 是否存在无箭头语义边？ | PASS | 所有 11 条边均配置 `endArrow=classic`。 |
| R13 | 是否有连线穿过节点？ | PASS | `preflight-4.json` 的 arrow-box-collision 为 0。 |
| R14 | 是否存在透明/低对比关键卡片？ | PASS | 关键卡片均有填充色和深色描边。 |
| R15 | 是否有不可编辑的 raster 依赖？ | PASS | XML 仅使用原生 mxCell，无 image 节点。 |
| R16 | 是否会把探索性查询误称为验证结果？ | PASS | Workflow 区分 exploratory，并以验证等级收口。 |
| R17 | 是否暗示 V2 已经完成实现？ | PASS | 图稿说明明确这是目标架构，不是实现状态报告。 |
| R18 | 画布截图是否被编辑器 chrome 或空白主导？ | PASS | 最终证据使用 `chrome=0` 预览并裁切为 640×380 canvas-only。 |

## Final self-score

| Dimension | Score / 10 | Notes |
| --- | ---: | --- |
| Semantic correctness | 9 | 完整表达 Pi-first / Pi-only 边界和 CodeQL 验证闭环。 |
| Hierarchy | 8 | 四个阅读区和主链路清楚。 |
| Node clarity | 8 | 节点命名和卡片内职责边界明确。 |
| Edge semantics | 8 | 方向、线型、边标签一致。 |
| Readability | 7 | 预览缩放下边标签偏小，但源图可编辑可放大。 |
| Style consistency | 8 | 统一圆角卡片、描边、字体和语义配色。 |
| Layout | 8 | 主流向左到右，治理与验证在下方形成反馈层。 |
| Polish | 7 | 无 raster、无 P0/P1 问题，保留少量已记录字体 WARN。 |

所有维度均 ≥ 6，满足交付门槛。
