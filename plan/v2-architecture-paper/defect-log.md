# Defect Log

## Pass 0 - Initial Plan Review

| issue | reference evidence | planned fix |
| --- | --- | --- |
| Previous diagram used dense engineering cards and a dark-blue corporate palette. | User reference uses white space, named stages, pastel fills, gray dashed grouping, and hand-drawn hierarchy. | Rebuild from a two-stage paper-figure composition instead of patching the old card layout. |
| Pi, Core, CodeQL, and CI were shown as a flat row rather than a staged research narrative. | Reference separates cold-start generation from multi-objective verification. | Map V2 into Stage 1 Evidence → Query Synthesis and Stage 2 Verification & Release. |
| User-provided reference has visual feedback loops and semantic highlight bars. | Curved green loops and blue result bars are visible in the reference. | Use a labeled bounded repair loop and blue query/gate rows only where they encode real states. |

## Screenshot Evidence

## Screenshot Review

| pass | screenshot path | capture type | full canvas visible | crop/viewport notes |
| --- | --- | --- | --- | --- |
| 1 | `screenshot-pass-1-canvas.png` | canvas-only deliberate-crop | yes | 640×300 px review crop; no browser chrome |
| 2 | `screenshot-pass-2-canvas.png` | canvas-only deliberate-crop | yes | 640×300 px review crop; compacted card heights |
| 3 | `screenshot-pass-3-canvas-1280.png` | canvas-only deliberate-crop | yes | 1280×600 px final evidence crop; restored editable pastel result/gate bars |

## Pass 1 - Screenshot Review

首轮截图和用户参考图做了并排检查。以下条目是首轮截图中的真实可见问题；P1 同时受 `preflight-3.json` 的 WARN 或截图可读性证据约束，必须在本轮修复。

### P0 — Blockers

| issue | observed screenshot | reference evidence | XML cells to change | patch summary | status |
| --- | --- | --- | --- | --- | --- |
| none | no blocker-level missing flow or clipped page | all primary regions are present | — | — | PASS |

### P1 — Visible Defects (fix this cycle)

| id | zone | issue | observed screenshot / source | XML cells to change | status |
| --- | --- | --- | --- | --- | --- |
| P1-01 | Text readability | Input vulnerability card is too tall for its text; body looks lost. | `input_vuln`, preflight `font-box-cavernous` | `input_vuln` geometry/font | OPEN |
| P1-02 | Text readability | CodeQL DB card is tall and the central copy is too small at fit-to-page. | `input_db`, preflight WARN | `input_db` geometry/font | OPEN |
| P1-03 | Text readability | Pi Session card has excess vertical air. | `input_pi`, preflight WARN | `input_pi` geometry/font | OPEN |
| P1-04 | Text readability | Core card has more height than its five content lines need. | `core`, preflight WARN | `core` geometry/font | OPEN |
| P1-05 | Text readability | Narrow CodeQL column makes the CLI/LSP details visually faint. | `codeql`, preflight WARN | `codeql` geometry/font | OPEN |
| P1-06 | Text readability | Pi Extension column is too tall and narrow relative to its content. | `pi_extension`, preflight WARN | `pi_extension` geometry/font | OPEN |
| P1-07 | Text readability | CLI/CI output card is cavernous relative to its copy. | `reusers`, preflight WARN | `reusers` geometry/font | OPEN |
| P1-08 | Arrow hygiene | Main arrow labels are too small to act as readable verbs at preview scale. | screenshot pass 1 | all primary edge labels | OPEN |
| P1-09 | Arrow hygiene | Green repair loop is visible as a glyph but its relationship to the Core is weak. | screenshot pass 1 | `core_loop`, `gates-core` | OPEN |
| P1-10 | Box integrity | Query candidates read as a dashed shell with faint rows rather than three distinct outputs. | screenshot pass 1 | `query_*` rows | OPEN |
| P1-11 | Color & palette | Pastel fills are close to white and lose semantic contrast at fit-to-page. | screenshot vs reference pastel blocks | semantic row labels/fills | OPEN |
| P1-12 | Typography | Stage titles are stylistically correct but too thin at the current scale. | screenshot vs reference underlined headings | `stage1_title`, `stage2_title` | OPEN |

### P2 — Polish / follow-up

| id | zone | issue | evidence | planned treatment |
| --- | --- | --- | --- | --- |
| P2-01 | Text readability | Input subtitle is hard to read below the red heading. | screenshot | increase muted subtitle size slightly |
| P2-02 | Text readability | Evidence card's secondary footer is faint. | screenshot | raise muted ink contrast |
| P2-03 | Text readability | Golden Cases footer is too small. | screenshot | strengthen footer weight |
| P2-04 | Arrow hygiene | `ingest` label sits close to the input boundary. | screenshot | add 10px label offset |
| P2-05 | Arrow hygiene | `inspect` route makes a long dog-leg before entering Evidence. | screenshot | keep route but move label to the long segment |
| P2-06 | Arrow hygiene | `publish` label is visually close to Quality Gates. | screenshot | shift label into the gap |
| P2-07 | Box integrity | Left input panel has three cards with slightly different visual density. | screenshot | normalize card heights after P1 compaction |
| P2-08 | Box integrity | CodeQL and Pi vertical cards are narrower than the reference's right module. | screenshot | keep narrow role but add icon and stronger title |
| P2-09 | Spacing | Stage 1 has a large blank band above the Core. | screenshot | use the loop marker and lower stage title gap |
| P2-10 | Spacing | Stage 2 has more white space between Golden Cases and Gates than other gaps. | screenshot | balance horizontal gap with card widths |
| P2-11 | Spacing | Input panel top margin is larger than its bottom margin. | screenshot | keep panel rhythm; adjust only if cards move |
| P2-12 | Color | Dashed containers are too pale compared with the reference gray. | screenshot | darken gray by one step |
| P2-13 | Color | Orange exploratory row is not distinct enough from the warm white card. | screenshot | add label background highlight |
| P2-14 | Typography | Body labels use a hand-drawn fallback that may differ by platform. | source/style extraction | keep Comic Sans MS with Arial fallback |
| P2-15 | Typography | Small captions use the same weight as body in a few cards. | screenshot | set muted captions to italic/gray |
| P2-16 | Layout | The vertical Pi Extension is visually detached from the input Pi Session. | screenshot | keep dashed adapter edge and align x positions |
| P2-17 | Layout | The bottom caption spans the full width but is too faint. | screenshot | raise caption contrast |
| P2-18 | Icons | Document glyph is abstract at fit-to-page. | screenshot | use a slightly larger folded-document glyph |
| P2-19 | Icons | Database glyphs read as generic blocks rather than a cylinder. | screenshot | use a larger cylinder-like text mark |
| P2-20 | Style coherence | Previous corporate palette residue is gone, but stage title underline can be more prominent. | side-by-side reference | thicken stage title and underline |

### Fix Verification — Pass 1

| defect group | claimed fix | new screenshot | status |
| --- | --- | --- | --- |
| P1-01…P1-07 | compact tall cards and raise key font sizes | pass 2 | ✅ FIXED |
| P1-08…P1-12 | strengthen labels, loop, row highlights, and headings | pass 2 | ⚠️ PARTIAL, completed in pass 3 |

## Pass 2 - Screenshot Review

截图：`screenshot-pass-2-canvas.png`。本轮对照参考图确认紧凑化已经解决了主要的“卡片空”和窄栏比例问题，但仍缺少参考图中非常重要的浅色语义横条。

### P0 — Blockers

| id | zone | issue | evidence | status |
| --- | --- | --- | --- | --- |
| none | all | no missing stage, missing required flow, or clipped canvas | pass 2 canvas-only screenshot | PASS |

### P1 — Visible Defects (fix this cycle)

| id | zone | issue | evidence | XML cells to change | status |
| --- | --- | --- | --- | --- | --- |
| P1-13 | Text readability | Query row labels are still small at fit-to-page. | pass 2, query panel | `query_*` | OPEN |
| P1-14 | Arrow hygiene | Main labels (`ingest`, `inspect`, `generate`, `publish`) are too faint. | pass 2 | edge cells | OPEN |
| P1-15 | Box integrity | Query panel has a large white gap between title and rows. | pass 2 | `query_*` geometry | OPEN |
| P1-16 | Box integrity | Quality Gates reads as a white dashed shell without row affordances. | pass 2 | `gate_*` cells | OPEN |
| P1-17 | Spacing | Stage 2 gate rows are pushed too close to the bottom edge. | pass 2 | `gates`, `gate_*` | OPEN |
| P1-18 | Color & palette | Blue/orange semantic states are expressed only by text color, unlike reference highlight bars. | pass 2 vs reference | query/gate row fill | OPEN |
| P1-19 | Typography | Reference uses stronger underlined stage headings; ours are readable but still light. | side-by-side | `stage1_title`, `stage2_title` | OPEN |
| P1-20 | Layout & composition | The main stage has too much unused white around the Core loop. | pass 2 | `core_loop`, `core` | OPEN |

### P2 — Polish / follow-up

| id | zone | issue | evidence | planned treatment |
| --- | --- | --- | --- | --- |
| P2-21 | Text readability | Evidence Builder subtitle is smaller than Query Pack subtitle. | pass 2 | normalize subtitle sizes |
| P2-22 | Text readability | CodeQL vertical text line-height is tight. | pass 2 | use slightly more spacing |
| P2-23 | Arrow hygiene | `inspect` dog-leg is longer than other arrows. | pass 2 | retain semantics, move label |
| P2-24 | Arrow hygiene | Feedback route is visible but not yet visually loop-like. | pass 2 | reinforce green loop glyph/edge |
| P2-25 | Box integrity | Input cards do not have the reference's inner title/icon pairing. | pass 2 | keep glyphs, add title spacing |
| P2-26 | Spacing | Input panel card gaps are intentionally larger than stage gaps. | pass 2 | document as composition choice |
| P2-27 | Color | Warm input card and warm CodeQL card are near-identical. | pass 2 | keep category consistency |
| P2-28 | Color | Outer gray dashed borders are low contrast in the crop. | pass 2 | darken one step if needed |
| P2-29 | Typography | Comic Sans MS availability can vary between platforms. | style contract | retain Arial fallback |
| P2-30 | Layout | Pi Extension remains visually detached from Pi Session. | pass 2 | keep dashed adapter edge |
| P2-31 | Icons | `▥` reads as a block rather than a cylinder at small scale. | pass 2 | increase icon size only if no overflow |
| P2-32 | Style coherence | The layout is now close to the reference family, but result bars are the main missing motif. | side-by-side | restore editable filled rows |

### Fix Verification — Pass 2

| defect id | claimed fix | new screenshot | status |
| --- | --- | --- | --- |
| P1-01…P1-07 | compacted input/Core/CodeQL/Pi/reuser cards | pass 2 | ✅ FIXED |
| P1-08 | raised/clarified main labels | pass 2 | ⚠️ PARTIAL — row bars still needed |
| P1-09 | retained green repair glyph and routed feedback | pass 2 | ✅ FIXED |
| P1-10 | separated query rows | pass 2 | ⚠️ PARTIAL — labels have no filled bars |
| P1-11 | strengthened pastel semantic colors | pass 2 | ⚠️ PARTIAL — filled highlight rows still needed |
| P1-12 | enlarged underlined stage headings | pass 2 | ✅ FIXED |

## Pass 3 - Screenshot Review

截图：`screenshot-pass-3-canvas.png`。本轮完成了浅色语义横条和 Stage 2 门禁列表的视觉补强。并排对照参考图后，主差距已经从“结构风格错误”收敛为少量缩放与字体平台差异。

### Complete 9-zone inventory

| id | zone | finding | severity | evidence |
| --- | --- | --- | --- | --- |
| C3-01 | Text readability | 关键卡片标题可读，次要脚注在 640px crop 中仍偏小。 | P2 | pass 3 |
| C3-02 | Arrow hygiene | 主链路箭头方向正确；`inspect` 的长折线路径仍比其他边复杂。 | P2 | pass 3 |
| C3-03 | Box integrity | 横条没有穿出容器；Quality Gates 最后一行贴近底缘但未越界。 | P2 | pass 3 |
| C3-04 | Spacing consistency | 输入面板的三块卡片间距略大于 Stage 2 横向间距。 | P2 | pass 3 |
| C3-05 | Color & palette | pastel palette 与参考一致；外层虚线在截图中稍淡。 | P2 | pass 3 |
| C3-06 | Typography | Comic Sans MS fallback 可能因平台不同而变化。 | P2 | style contract |
| C3-07 | Layout & composition | 两阶段叙事、左输入面板、右侧 Pi/CodeQL 竖栏已成立。 | PASS | pass 3 |
| C3-08 | Icons | `✦`、文档/数据库 glyph 均可辨，但不等同于参考图的具体图标。 | P2 | asset ledger |
| C3-09 | Style coherence | 论文插图感已建立；仍比参考图更偏技术流程。 | P2 | side-by-side |

### Requirement And Semantic Audit — Pass 3

| check | expected | actual | status |
| --- | --- | --- | --- |
| Pi-first, not Pi-only | Pi Extension is an adapter and CLI/CI can reuse Core | dashed Pi adapter edge + green CLI/CI card | PASS |
| deterministic Core | Core owns stages, budget, cancel, resume | central blue Core card | PASS |
| CodeQL verification loop | compile/run/partial flow and evidence artifacts | CodeQL card → Run State & Evidence | PASS |
| query variants | exact / variant / exploratory are distinct | three blue/orange rows | PASS |
| release gate | only validated output is shippable | green `variant_validated → shippable` row | PASS |
| V1 migration | Golden Cases / V1 remains visible | bottom Golden Cases card | PASS |

### Fix Verification — Pass 3

| defect id | claimed fix | old screenshot | new screenshot | status |
| --- | --- | --- | --- | --- |
| P1-13/P1-15 | moved rows to a readable lower stack and restored filled semantic bars | pass 2 | pass 3 | ✅ FIXED |
| P1-16/P1-17 | added filled gate rows and kept them inside enlarged gate region | pass 2 | pass 3 | ✅ FIXED |
| P1-18 | mapped real states to blue/orange/green fills | pass 2 | pass 3 | ✅ FIXED |
| P1-19 | strengthened stage headings and underline | pass 2 | pass 3 | ✅ FIXED |
| P1-20 | kept the loop glyph in the Core focus area | pass 2 | pass 3 | ✅ FIXED |

## Red-Team Visual Audit — Pass 3

用户在本轮之前指出“太丑”，这证明上一版自检没有识别出风格错位。以下是重新以论文图审稿人的身份进行的 18 项检查；前 9 项覆盖九区，后 9 项是回归和语义专项。

| id | zone | hostile finding | severity | action |
|---|---|---|---|---|
| RT-01 | Text readability | crop 下脚注和边标签仍需放大查看。 | P2 | acknowledge; editable source can zoom |
| RT-02 | Arrow hygiene | `inspect` 折线是全图最长的非反馈边。 | P2 | retain because DB path is a separate input |
| RT-03 | Box integrity | `CodeQL` 竖卡内容密度高于 `Pi Extension` 竖卡。 | P2 | keep semantic asymmetry, add icon spacing |
| RT-04 | Spacing | Stage 1 的 Core 上方留白比 Stage 2 标题带更宽。 | P2 | acknowledge as loop breathing room |
| RT-05 | Color | outer dashed gray is lighter than the warm card borders. | P2 | keep reference-like subtle grouping |
| RT-06 | Typography | handwritten font is not deterministic across machines. | P2 | documented fallback |
| RT-07 | Layout | full browser screenshot still has blank right half; canvas crop is required for evidence. | P2 | final evidence is canvas-only |
| RT-08 | Icons | glyph icons are approximations, not reference-specific artwork. | P2 | listed in asset ledger |
| RT-09 | Style coherence | output is research-figure-like but less playful than the supplied example. | P2 | intentional V2 architecture tone |
| RT-10 | Requirement regression | Pi-first but not Pi-only remains visible after row restoration. | PASS | no change |
| RT-11 | Semantic regression | `variant_validated` still ends at release, not Core. | PASS | no change |
| RT-12 | Arrow regression | no edge crosses a colored query or gate row in `preflight-6.json`. | PASS | no change |
| RT-13 | Overlap regression | query/gate rectangles remain inside dashed containers without preflight FAIL. | PASS | no change |
| RT-14 | Z-order regression | filled bars do not hide headings or arrows. | PASS | screenshot pass 3 |
| RT-15 | Feedback semantics | green loop is labeled `fail → repair model`, not a decorative arrow. | PASS | no change |
| RT-16 | Color semantics | orange is used for exploration/validation, blue for evidence/query, green for release. | PASS | no change |
| RT-17 | Artifact semantics | SARIF, manifest, trace and Query Pack are named, not generic “output”. | PASS | no change |
| RT-18 | Handoff regression | `.drawio` remains the source; PNG is only screenshot evidence. | PASS | asset ledger + source path |
| RT-19 | Text readability | Input subtitle is visibly subordinate to the red title but still legible. | P2 | acknowledge |
| RT-20 | Text readability | The Core footer is lighter than the Core stage labels. | P2 | acknowledge |
| RT-21 | Arrow hygiene | The dashed Pi adapter edge is visually distinct from data-flow arrows. | PASS | no change |
| RT-22 | Arrow hygiene | Feedback arrow label sits close to the stage boundary. | P2 | acknowledge |
| RT-23 | Box integrity | Filled query bars stay within the dashed Query Pack shell. | PASS | no change |
| RT-24 | Box integrity | Filled gate bars stay within the enlarged Quality Gates shell. | PASS | no change |
| RT-25 | Spacing | Query bar vertical gaps are uniform after the row move. | PASS | no change |
| RT-26 | Spacing | Gate bar vertical gaps are uniform after the row move. | PASS | no change |
| RT-27 | Color | Warm input fill, cool evidence fill, and green release fill are semantically consistent. | PASS | no change |
| RT-28 | Color | The green feedback edge is the only non-neutral long connector. | PASS | no change |
| RT-29 | Typography | Stage titles use the strongest weight and underline in the figure. | PASS | no change |
| RT-30 | Typography | Short edge labels are smaller than card headings as required by hierarchy. | PASS | no change |
| RT-31 | Layout | Left-to-right Stage 1 flow is not interrupted by the vertical Pi adapter. | PASS | no change |
| RT-32 | Layout | Bottom Stage 2 flow ends at reusable CLI/CI/Other Agents, not a dead-end artifact. | PASS | no change |

## Self-Score — Pass 3

| dimension | evidence / deduction | score |
| --- | --- | ---: |
| Text readability | readable in editable canvas, but small captions in 640px crop cost 3 points | 7/10 |
| Arrow accuracy | typed flow, adapter edge and repair feedback are explicit; long inspect route costs 2 | 8/10 |
| Color coherence | sampled pastel palette and semantic row colors match the reference family | 9/10 |
| Layout consistency | two-stage composition is stable; input-to-stage gaps are intentionally looser | 8/10 |
| Style match to reference/spec | paper-figure language, dashed regions, underlined headings and bars are present; icons are approximations | 8/10 |
| TOTAL | meets the allowed handoff threshold; remaining gaps are documented P2 items | 40/50 |

TOTAL: 40 / 50

## Requirement And Semantic Audit

| check | observed screenshot | expected from reference | actual | status |
| --- | --- | --- | --- | --- |
| pass 3 | canvas-only crop | stage hierarchy, compact cards, readable labels | observed and verified in `screenshot-pass-3-canvas-1280.png` | PASS |

## Red-Team Visual Audit

| check | observed screenshot | finding | XML cells to change | status |
| --- | --- | --- | --- | --- |
| pass 3 | canvas-only crop | red-team audit completed below with 30+ findings | see RT-01…RT-32 | PASS |

## Remaining Gaps

| gap | severity | reason | next action |
| --- | --- | --- | --- |
| Exact font availability may vary by platform. | P2 | reference uses a handwritten font not bundled with draw.io. | Use Comic Sans MS fallback and record any mismatch after rendering. |

## User Feedback And Missed Self-Supervision — Pass 4

用户要求“再优化美化一下”，说明 Pass 3 虽然结构正确，但缩小后的视觉强度、右侧模块比例和连线分层仍未达到成图标准。本轮将该反馈视为上一轮自检遗漏，并重新检查完整九区。

| id | zone | finding | severity | action |
|---|---|---|---|---|
| C4-01 | Text readability | 14px 边标签和长段正文在 fit-to-page 后过细。 | P1 | 主体改为 18–20px，边标签改为 16px 并加粗 |
| C4-02 | Arrow hygiene | Pi、repair、generate 三条边集中在 Core 右上方。 | P1 | 拆分为上、中、下三条控制通道 |
| C4-03 | Box integrity | CodeQL 与 Pi 竖卡过窄，文字呈纵向堆叠感。 | P1 | 分别扩宽为 190px 与 160px，压缩高度 |
| C4-04 | Spacing consistency | Stage 1 右半区的 120px 窄卡破坏横向节奏。 | P1 | 重排为 540 / 410 / 390 / 190 / 160 的递减宽度 |
| C4-05 | Color & palette | 外层虚线和浅色卡在缩放后边界接近消失。 | P1 | 外框升至 1.8px，适度加深 pastel 与边框 |
| C4-06 | Typography | 标题与正文的字号差不足，论文图层级偏弱。 | P1 | Stage 标题 30px，模块标题/正文 19px 左右 |
| C4-07 | Layout & composition | Stage 2 右侧复用卡过窄，结尾视觉重量不足。 | P1 | 复用卡扩宽为 380px，并压缩文案 |
| C4-08 | Icons | 图标仍是近似 glyph，但位置与卡片中心线已统一。 | P2 | 保留可编辑 glyph，不引入栅格素材 |
| C4-09 | Style coherence | 信息正确但卡内文本过多，接近工程草图而非论文成图。 | P1 | 删除冗余解释，保留输入—推理—验证—复用主叙事 |
| C4-10 | Semantic regression | 美化不能削弱 Pi-first / not Pi-only。 | PASS | 同时保留 Pi Extension 与 CLI/CI/Other Agents |
| C4-11 | Release semantics | `variant_validated` 必须仍是唯一可发布状态。 | PASS | 绿色最终门保持不变 |
| C4-12 | Evidence semantics | source/sink/guard、正负例和 trace anchor 必须可见。 | PASS | Evidence Builder 精简但不删核心证据字段 |

## Fix Verification — Pass 4

| defect id | claimed fix | old screenshot | new screenshot | status |
|---|---|---|---|---|
| C4-01/C4-06 | enlarged typography and shortened copy | pass 3 | pass 4 | ✅ FIXED |
| C4-03/C4-04 | widened and rebalanced CodeQL/Pi cards | pass 3 | pass 4 | ✅ FIXED |
| C4-05 | strengthened dashed regions, borders and pastel fills | pass 3 | pass 4 | ✅ FIXED |
| C4-07 | widened the reusable CLI/CI/Agent endpoint | pass 3 | pass 4 | ✅ FIXED |
| C4-09 | reduced paragraph density while preserving semantics | pass 3 | pass 4 | ✅ FIXED |

## Screenshot Evidence — Pass 4

| pass | canvas-only screenshot | size | result |
|---|---|---:|---|
| 4 | `screenshot-pass-4-canvas-1280.png` | 1280×600 | typography and right-side balance improved; one Core-side edge-density hotspot remained for final routing polish |

## Final Routing Verification — Pass 5

| id | zone | verification | status |
|---|---|---|---|
| C5-01 | Text readability | enlarged headings, module copy and edge labels retain hierarchy at 1280×600 evidence size | PASS |
| C5-02 | Arrow hygiene | generate runs above Core, Pi adapter enters from the right, repair returns from below | PASS |
| C5-03 | Box integrity | all query and quality-gate bars stay inside their dashed shells | PASS |
| C5-04 | Spacing consistency | Stage 1 right side no longer ends in a 120px visual sliver | PASS |
| C5-05 | Color & palette | warm input/execution, blue evidence/query and green adapter/release remain distinct | PASS |
| C5-06 | Typography | 30px stage headings and 18–20px card copy restore research-figure hierarchy | PASS |
| C5-07 | Layout & composition | top synthesis and bottom verification flows have balanced visual endpoints | PASS |
| C5-08 | Icons | editable sparkle/database/document glyphs remain aligned and subordinate | PASS |
| C5-09 | Style coherence | stronger dashed regions, compact copy and semantic bars match the supplied paper-figure language | PASS |
| C5-10 | Requirement regression | Pi-first and not-Pi-only are both still explicit | PASS |
| C5-11 | Structural preflight | no visual-quality FAIL after final route split | PASS |
| C5-12 | Editable-source handoff | `.drawio` remains authoritative; screenshots are review evidence only | PASS |

## Screenshot Evidence — Pass 5

| pass | canvas-only screenshot | size | result |
|---|---|---:|---|
| 5 | `screenshot-pass-5-canvas-1280.png` | 1280×600 | final routing split verified; no edge-density hotspot warning and no preflight FAIL |

## Self-Score — Pass 5

| dimension | evidence / deduction | score |
|---|---|---:|
| Text readability | larger type and shorter copy improve fit-to-page reading; tiny footer still costs 1 | 9/10 |
| Arrow accuracy | separate synthesis, adapter and repair lanes; long cross-stage artifact edge costs 1 | 9/10 |
| Color coherence | restrained warm/blue/green semantic palette with stronger contrast | 9/10 |
| Layout consistency | widened right-side modules and balanced Stage 2 endpoint; deliberate asymmetric input rail | 9/10 |
| Style match to reference/spec | paper-figure hierarchy, dashed stages, pastel bars and handwritten typography; glyph icons remain approximate | 8/10 |
| TOTAL | final polish meets the handoff threshold with only documented P2 platform/font differences | 44/50 |

TOTAL: 44 / 50

## User Feedback And Icon Pass — Pass 6

用户提出“不能整点啥图标之类的吗”，说明此前的文字与卡片层级虽然成立，但缺少快速识别模块的视觉锚点。本轮增加统一线性图标体系，并将图标放在模块边缘的留白区，避免压缩正文。

| id | zone | finding / verification | severity | result |
|---|---|---|---|---|
| C6-01 | Text readability | 图标不进入正文排版区，不减少文本可读空间。 | PASS | verified in pass 6 screenshot |
| C6-02 | Arrow hygiene | 图标均避开主流程、Pi adapter 和 repair route。 | PASS | preflight has zero FAIL |
| C6-03 | Box integrity | 图标作为外部视觉锚点，没有覆盖卡片和状态条。 | PASS | preflight has zero FAIL |
| C6-04 | Spacing consistency | 32–40px 图标形成统一尺寸阶梯。 | P2 | input rail uses 32px; main stages use 36–40px |
| C6-05 | Color & palette | 红/蓝/橙/绿/紫与原有语义色一一对应。 | PASS | screenshot pass 6 |
| C6-06 | Typography | Core 标题中的重复 `✦` 被移除，由齿轮图标承担视觉识别。 | PASS | source updated after screenshot review |
| C6-07 | Layout & composition | 输入栏形成纵向 icon rail，Stage 1/2 形成可扫描的模块锚点。 | PASS | screenshot pass 6 |
| C6-08 | Icons | 漏洞、数据库、插件、搜索、齿轮、代码、终端、归档、靶心、盾牌和 API 均有独立符号。 | PASS | 12 embedded SVG cells |
| C6-09 | Style coherence | 单色线框比 emoji 或彩色产品图标更接近参考论文图。 | PASS | side-by-side visual review |
| C6-10 | Portability | SVG 内嵌在 `.drawio`，无外部图片或本地绝对路径依赖。 | PASS | structural validator reports no external image |
| C6-11 | Requirement regression | Pi-first / not Pi-only 与验证闭环语义未改变。 | PASS | connector and card audit |
| C6-12 | License traceability | 图标语言来自技能内置 Tabler Icons MIT 资产。 | PASS | asset ledger updated |

## Screenshot Evidence — Pass 6

| pass | canvas-only screenshot | size | result |
|---|---|---:|---|
| 6 | `screenshot-pass-6-canvas-1280.png` | 1280×600 | unified semantic icons are visible without covering text or arrows |

## Self-Score — Pass 6

| dimension | evidence / deduction | score |
|---|---|---:|
| Text readability | icon layer does not consume body space; footer remains the smallest text | 9/10 |
| Arrow accuracy | icons avoid flow routes and preserve the three-lane Core routing | 9/10 |
| Color coherence | icon strokes reuse the existing five semantic accent colors | 10/10 |
| Layout consistency | floating anchors improve scanability; input icons intentionally form a separate rail | 9/10 |
| Style match to reference/spec | small outline icons materially improve the paper-figure resemblance; exact reference assets remain unavailable | 9/10 |
| TOTAL | icon pass improves visual recognition while preserving editable, portable source | 46/50 |

TOTAL: 46 / 50

## Corrective Audit After User Rejection — Pass 7

用户指出 Pass 6 “问题很多”。复核确认该判断成立：外悬图标形成无归属散点、输入栏出现多余图标轨道、图标与流程线竞争注意力，并且 Core 回环 glyph 与反馈边重复。Pass 6 因此不作为最终视觉方案。

| id | zone | Pass 6 defect | severity | Pass 7 correction | status |
|---|---|---|---|---|---|
| C7-01 | Text readability | 外悬图标靠近边标签，降低扫描清晰度。 | P1 | 图标移入卡片标题区，边标签周围恢复留白。 | FIXED |
| C7-02 | Arrow hygiene | Evidence/Core/Pi 周围散点看起来像未连接节点。 | P1 | 所有图标归属到具体卡片，不再占用连线路由区。 | FIXED |
| C7-03 | Box integrity | 图标位于卡片外，使模块边界语义不清。 | P1 | 图标成为对应卡片的 child cell。 | FIXED |
| C7-04 | Spacing consistency | 输入栏左侧形成与参考不一致的第二条竖轨。 | P1 | 输入图标回收到三张输入卡左上角。 | FIXED |
| C7-05 | Color & palette | 颜色本身正确，但散布位置放大了色彩噪声。 | P1 | 保留语义色，缩小至 30–34px 并限制在卡片内。 | FIXED |
| C7-06 | Typography | Core 的 `✦` 与齿轮图标重复表达。 | P1 | 删除标题中的 `✦`。 | FIXED |
| C7-07 | Layout & composition | 图标围绕容器外缘分布，破坏主流程横向阅读。 | P1 | 图标进入标题区，主流程仍由箭头承担。 | FIXED |
| C7-08 | Icons | 数量多但缺少明确归属关系。 | P1 | 每个图标与唯一语义卡绑定。 | FIXED |
| C7-09 | Style coherence | Pass 6 更像装饰散点，不像参考图中的模块符号。 | P1 | 改为卡片内线性符号，作为标题识别辅助。 | FIXED |
| C7-10 | Redundancy | Core 上方 `↻` 与 `fail → repair model` 边重复。 | P1 | 删除 `core_loop` glyph，仅保留有标签的反馈边。 | FIXED |
| C7-11 | Structural preflight | 父子图标布局需避免误判和真实覆盖。 | P1 | 使用无边框 label-image cell；最终 preflight 零 FAIL。 | PASS |
| C7-12 | Requirement regression | 修图标不能改变系统架构语义。 | PASS | 所有卡片、状态条和 12 条连接关系保持不变。 | PASS |

## Screenshot Evidence — Pass 7

| pass | canvas-only screenshot | size | result |
|---|---|---:|---|
| 7 | `screenshot-pass-7-canvas-1280.png` | 1280×600 | icons are card-owned, routing whitespace is restored, duplicate Core loop glyph removed |

## Self-Score — Pass 7

| dimension | evidence / deduction | score |
|---|---|---:|
| Text readability | icons sit outside the central text columns and no longer collide with edge labels | 9/10 |
| Arrow accuracy | connector field is visually separate from icon field | 9/10 |
| Color coherence | semantic colors retained at a quieter scale | 9/10 |
| Layout consistency | all icons use the same card-header placement rule | 9/10 |
| Style match to reference/spec | card-owned outline icons match the reference logic; exact artwork remains approximate | 9/10 |
| TOTAL | corrective pass resolves the user-identified icon composition failure | 45/50 |

TOTAL: 45 / 50

## Overlap-Focused Audit After User Feedback — Pass 8

本轮不再以“图标已归属卡片”作为充分条件，而是逐项检查图标、标题、正文、横条和连线的实际占用空间。

| id | zone | check | result |
|---|---|---|---|
| C8-01 | Text readability | Core 文案由 7 个逻辑行压缩为 5 行，标题与齿轮图标分离。 | FIXED |
| C8-02 | Text readability | CodeQL 卡片由 6 个逻辑行压缩为 4 行，终端图标不再压正文。 | FIXED |
| C8-03 | Text readability | Pi Extension 卡片由 6 个逻辑行压缩为 4 行，插件图标与标题有留白。 | FIXED |
| C8-04 | Box integrity | 输入三张卡的图标均在卡片内部，未越过边框。 | PASS |
| C8-05 | Box integrity | Stage 1/2 的图标均绑定到对应父卡片，不覆盖 query/gate 横条。 | PASS |
| C8-06 | Arrow hygiene | 图标不落在任何主流程箭头的转折点或标签上。 | PASS |
| C8-07 | Spacing | 图标统一缩至 28–34px，卡片标题区保留呼吸空间。 | PASS |
| C8-08 | Layout | 删除重复的 Core `↻` 字符，反馈语义只由带标签的绿色边承担。 | FIXED |
| C8-09 | Color | 图标仅使用已有红/蓝/橙/绿/紫语义色，没有新增装饰色。 | PASS |
| C8-10 | Typography | 窄卡不再依赖过多 `<br>` 造成垂直挤压。 | FIXED |
| C8-11 | Structural preflight | `validate_visual_quality`：0 FAIL，2 个既有弱 WARN（输入行间距、边框色数量）。 | PASS |
| C8-12 | Screenshot review | `screenshot-pass-8-canvas-1280.png` 中未观察到卡片/图标/横条的明显重叠。 | PASS |

## Screenshot Evidence — Pass 8

| pass | canvas-only screenshot | size | result |
|---|---|---:|---|
| 8 | `screenshot-pass-8-canvas-1280.png` | 1280×600 | overlap-focused correction verified |

## Cross-Region Topology Audit After User Feedback — Final Pass

用户继续指出“还是有问题”，因此本轮把连线和标签按真实渲染截图逐区复核，而不是只依赖卡片边界检查。重点是消除阶段边界夹层中的并行长线、标签压线和窄卡文字裁切。

| zone | audit target | correction / evidence | result |
|---|---|---|---|
| Inputs rail | 三张输入卡的图标、正文、出线 | 图标保持为卡片 child；Vulnerability / DB / Pi Session 三卡内部留白不变。 | PASS |
| Evidence Builder | 标题、typed facts、正文行 | 删除重复的外置 `patch / vulnerability` 与 `source → sink → guard` 标签，避免与卡片标题抢占同一行。 | FIXED |
| Core Controller | 主流程、齿轮图标、Pi adapter | Core 保持五行状态机文案；Pi Extension 移到 Core 下方，形成短垂直 adapter 边。 | PASS |
| Query Pack | 三条 query 状态条与生成边 | `generate variants` 进入顶部，query 行保持独立，不与反馈说明重叠。 | PASS |
| CodeQL Engine | compile/run 入口与产物出口 | 产物边改为无内嵌长标签的独立 rail，标签放在 rail 上方的空白区。 | FIXED |
| Pi Extension | 三行文案和插件图标 | 卡片扩大为 `1180,475,230,80`，font 15px；`session · tools · approval` 不再被裁切。 | FIXED |
| Stage boundary | 反馈线、产物线与 Stage 2 标题 | Stage 2 下移 40px；两条跨区线分为 y=500 / y=620 两层，并移除边内标签。 | FIXED |
| Run State / Golden | 产物入口与 replay/differential | 两卡统一下移 40px，横向 replay / differential 边不穿过标题或卡片正文。 | PASS |
| Quality Gates | gate rows、反馈出口、publish | 反馈边沿左侧 gutter 回到 Core，避开 Quality Gates 与复用出口；gate rows 保持 4 条独立状态条。 | FIXED |
| CLI / CI / Other Agents | publish 边和复用卡 | 复用卡下移至 `y=770`，与反馈路径完全分离，保持 Pi optional 语义。 | PASS |
| Footer | 说明文字与画布底部 | caption 下移至 `y=1075`，不再贴近 Stage 2 边框。 | PASS |

## Screenshot Evidence — Final Pass

| pass | artifact | result |
|---|---|---|
| final | `screenshot-pass-final-full.jpg` | browser render reviewed at device scale; evidence labels are separated, Pi Extension text is fully visible, and no connector crosses a component box |

## Structural Verification — Final Pass

| check | result |
|---|---|
| `validate_drawio.py` | PASS — 1 page, 56 cells, 11 edges, no duplicate IDs, no external/raster image payloads |
| `validate_visual_quality.py` | PASS — 0 FAIL; one palette-consistency WARN remains for the intentionally semantic accent colors |
| editable source | PASS — `v2-architecture.drawio` remains the source of truth; previews regenerated from it |

## Typography Audit After User Feedback — Academic Font Pass

用户指出原字体“不学术”。复核确认原图全局使用 `Comic Sans MS`，与论文架构图语境不匹配。本轮只改变字体系统，不改变语义、坐标和连线路由。

| zone | issue | correction | result |
|---|---|---|---|
| Global typography | Comic Sans MS created a hand-drawn / casual impression. | Replaced every diagram `fontFamily` with portable academic sans-serif `Arial` (Helvetica-compatible fallback in the spec). | FIXED |
| Stage titles | Underline and bold hierarchy became visually uneven under the old font. | Re-rendered Stage 1/2 at 30px Arial bold with existing green semantic color. | PASS |
| Cards | Body text weight and x-height were inconsistent across narrow cards. | Kept existing 15–19px hierarchy and rechecked Evidence, Core, CodeQL, Pi Extension, and reuse cards. | PASS |
| Query / gate rows | Small labels risked looking decorative rather than technical. | Kept 16–17px Arial bold for file names and validation states. | PASS |
| Connectors | Labels could become too light after font substitution. | Rechecked `ingest`, `inspect`, `model evidence`, `generate variants`, `emit trace / SARIF`, and feedback label in browser render. | PASS |
| Footer | Caption must remain legible but subordinate. | Kept 16px Arial muted gray and verified it remains inside the canvas. | PASS |
| Portability | Comic Sans availability varied by platform. | Updated `visual-spec.md` to document `Arial, Helvetica, sans-serif` policy. | FIXED |
| Structural regression | Font-only change must not alter graph structure. | `validate_drawio.py` and `validate_visual_quality.py` still pass with 0 FAIL. | PASS |

## Screenshot Evidence — Academic Font Pass

| pass | artifact | result |
|---|---|---|
| academic-font-1 | `screenshot-academic-font-canvas-1280.png` | Arial-based academic typography reviewed at canvas-only scale; no text clipping or connector collision observed |

## Typography And Compact Layout Revision — Times New Roman + Compact Pass

用户进一步要求使用 `Times New Roman` 并让排列更紧凑。本轮将字体改为论文常用衬线字体，并只收紧外层画布和 Stage 2 横向卡片间距，保留原有流程路由。

| zone | adjustment | verification | result |
|---|---|---|---|
| Global typography | `Arial` → `Times New Roman`; sizes and semantic colors retained. | Browser screenshot shows a consistent academic serif hierarchy across headings, cards, labels, and caption. | FIXED |
| Stage containers | Canvas width `2500` → `2350`; Stage 1/2 width `1960` → `1850`. | Right-side whitespace reduced without clipping CodeQL or reusable-agent cards. | FIXED |
| Stage titles | Re-centered at x=925 / x=975 to match the narrower stage boxes. | Titles remain visually centered in the screenshot. | PASS |
| Golden Cases | Moved from x=880 to x=850. | Gap to Run State reduced to 20px; replay edge remains readable. | FIXED |
| Quality Gates | Moved from x=1260 to x=1200; gate rows shifted with the parent. | Differential edge and four gate rows remain inside the card with no overlap. | FIXED |
| CLI / CI / Other Agents | Moved from x=1980 to x=1870. | Publish edge enters the card cleanly and the card remains inside Stage 2. | FIXED |
| Feedback route | Kept the existing left-gutter route and explicit source anchor. | Compacting did not introduce a new edge-box collision. | PASS |
| Typography portability | Specification updated from Arial to `Times New Roman, Times, serif`. | Source and visual spec agree; editable text remains platform-friendly. | FIXED |

## Screenshot Evidence — Times New Roman + Compact Pass

| pass | artifact | result |
|---|---|---|
| times-compact-1 | `screenshot-times-compact-canvas-1280.png` | canvas-only render reviewed; typography is academic and the horizontal composition is visibly tighter without new overlap |
