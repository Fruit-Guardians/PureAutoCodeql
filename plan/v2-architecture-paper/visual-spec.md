# Visual Spec

## Source

- Reference image: `/var/folders/2z/ldqq73ps0z96pl_vz7y6j2p80000gn/T/codex-clipboard-9bad0dd9-1a53-4ba4-a003-f09993976738.png`
- Target drawio: `v2-architecture.drawio`
- Canvas: 2500 × 1100, white background, 2.27:1 landscape
- Font policy: academic serif stack `Times New Roman, Times, serif`; all important content remains editable text and renders consistently across macOS, Linux, and Windows.

## Style Extraction: reference image

The palette was sampled from the supplied PNG with PIL quantization and then checked visually against the rendered reference. The dominant fills are `#FFF9F6`, `#EAF3F6`, `#F6FFEF`, `#FFF7ED`, and `#EAE0D6`; the screenshot uses a near-black body ink and muted gray dashed containers.

### 1. Palette

| role | hex | used on |
| --- | --- | --- |
| background | `#FFFFFF` | canvas |
| primary fill | `#FFF9F6` | warm input/output cards |
| secondary fill | `#EAF3F6` | evidence/query cards |
| green fill | `#F6FFEF` | policy, serving, release cards |
| orange fill | `#FFF7ED` | reward / validation cards |
| pale neutral | `#EAE0D6` | soft separators and warm highlights |
| heading red | `#A82424` | input and problem headings |
| stage green | `#1D542C` | stage titles and feedback labels |
| blue accent | `#337CA7` | evidence labels and result bars |
| orange accent | `#C87A3A` | query/reward emphasis |
| border gray | `#B7B9B5` | outer dashed regions |
| body ink | `#09180B` | primary text |
| muted ink | `#6C716D` | captions and secondary text |

Total distinct colors: 12 including semantic accents; the visible fill palette stays within 5–8 pastel families.

## Global Style

- Background: white, no shadow.
- Primary font: Times New Roman with Times fallback.
- Stroke style: 1.8px warm gray/brown/blue strokes; outer regions use visible but restrained 8 8 dashes.
- Arrow style: small classic arrowheads, neutral gray for data flow and green for bounded repair feedback.
- Color palette: pastel warm white, blue, green, orange, muted gray with red/green headings.

### 2. Typography

- Heading font: Times New Roman, 28–30px, bold, green/red by role, often underlined for stage headings.
- Subheading font: Times New Roman, 19–20px, bold.
- Body text font: Times New Roman, 17–19px, regular/bold for key words.
- Small label / caption font: Times New Roman, 15–16px, muted gray.
- Code / mono font: Arial, 13px only for JSON-like artifact snippets.

### 3. Shape Language

- Corner radius: subtle rounded cards, 12–18px; no heavy shadow.
- Stroke width for boxes: 1.8px; important focus boxes 2.2px.
- Stroke width for arrows: 1.8–2.2px.
- Dash pattern for containers: 8 8, muted gray.
- Shadow: no.
- Fill opacity for background regions: 0% for outer containers; 92–100% for semantic cards.

### 4. Layout Rhythm

- Outer margin: 80–100px.
- Gap between major regions: 35–45px vertical.
- Gap between same-row elements: 35–55px horizontal.
- Padding inside boxes: 18px vertical, 22px horizontal.
- Typical box width: 280–620px; height 150–300px.
- Grid alignment: 10px grid; all major positions are multiples of 10.

### 5. Arrow Grammar

- Default arrow type: small classic arrowhead.
- Arrow color: `#8C918E` neutral gray; semantic feedback uses `#7C918B` green.
- Arrowhead size: small/medium.
- Routing style: mostly orthogonal/straight; feedback uses a deliberate loop route.
- Do arrows have labels? yes, short verb phrases at 13–14px.
- Do arrows use color coding by meaning? only feedback/policy edges are green/orange; ordinary data flow stays gray.

### 6. Icon Language

- Icon style: compact single-color Tabler-outline SVG adaptations, embedded directly in the draw.io source.
- Icon size: 30–34px typical, embedded in the upper-left header area of its semantic card.
- Icon stroke width: 1.5px.
- Icons color-coded by category: yes, blue for evidence, purple for agent/core, green for policy/release.
- Source: bundled MIT-licensed Tabler icon language plus editable draw.io connectors; no external raster.

### 7. Density & Composition

- Diagram type: two-stage pipeline with side input panel and feedback loops.
- Number of major regions: 3 (inputs, Stage 1, Stage 2).
- Content density: medium-dense but airy.
- Use of whitespace: generous, with large white gaps between stage cards.
- Panel labels: named stage headings, not A/B/C.
- Legend: no standalone legend; line meaning is explained in the small caption.
- Caption below diagram: yes, one muted sentence.

## Regions

| id | bbox x,y,w,h | role | visual notes |
| --- | --- | --- | --- |
| `input_panel` | 80,120,330,860 | user-provided evidence and Pi entry | vertical warm panel with red title |
| `stage_1` | 450,90,1960,480 | evidence-to-query synthesis | large gray dashed container, green underlined title |
| `stage_2` | 450,610,1960,390 | verification and release | large gray dashed container, green underlined title |
| `caption` | 90,1025,2320,35 | design intent | muted one-line footer |

## Text Blocks

| id | bbox x,y,w,h | text | font | alignment | priority |
| --- | --- | --- | --- | --- | --- |
| `input_title` | 105,145,280,40 | V2 Inputs | 25px red bold | center | high |
| `stage1_title` | 925,105,900,45 | Stage 1: Evidence → Query Synthesis | 25px green underlined | center | high |
| `stage2_title` | 1000,665,800,45 | Stage 2: Verification & Release | 25px green underlined | center | high |
| `core_title` | 1190,320,360,35 | Core Workflow Controller | 18px bold | center | high |
| `pi_title` | 1180,475,230,80 | Pi Extension | 15px green bold | center | high |

## Shapes

| id | bbox x,y,w,h | type | fill | stroke | notes |
| --- | --- | --- | --- | --- | --- |
| `input_vuln` | 105,225,280,160 | rounded card | `#FFF7F1` | `#C4A897` | vulnerability description / patch |
| `input_db` | 105,470,280,150 | rounded card | `#E5F1F6` | `#7191AA` | CodeQL DB path / source |
| `input_pi` | 105,690,280,160 | rounded card | `#F2FBEA` | `#708A82` | Pi session entry |
| `evidence` | 500,165,540,300 | dashed card | none | `#A9ADA9` | evidence extraction and source/sink model |
| `core` | 1090,280,410,180 | rounded focus card | `#EAF3F6` | `#337CA7` | deterministic controller with loop |
| `queries` | 1550,165,390,300 | dashed card | `#FFFFFF` | `#819DB3` | exact / variant / exploratory rows |
| `codeql` | 1990,220,190,190 | rounded card | `#FFF9F6` | `#C4A897` | CodeQL DB + CLI/LSP |
| `pi_extension` | 1180,475,230,80 | rounded adapter card | `#F6FFEF` | `#7C918B` | host interaction boundary below Core |
| `artifacts` | 500,730,330,250 | dashed card | `#FFFFFF` | `#C4A897` | run state, evidence, SARIF |
| `golden` | 850,730,330,250 | dashed card | `#FFFFFF` | `#C4A897` | V1 baseline and golden cases |
| `gates` | 1200,730,650,290 | dashed card | `#FFF7ED` | `#C4A897` | validation levels and release gate |
| `reusers` | 1870,770,380,170 | rounded card | `#F6FFEF` | `#7C918B` | CLI / CI / Other Agents |

## Connectors

| id | from | to | route | arrowheads | label | notes |
| --- | --- | --- | --- | --- | --- | --- |
| `e-input-evidence` | `input_vuln` | `evidence` | straight right | classic | ingest | primary input |
| `e-db-evidence` | `input_db` | `evidence` | straight right | classic | inspect | DB context |
| `evidence-core` | `evidence` | `core` | orthogonal | classic | model evidence | source/sink facts |
| `core-queries` | `core` | `queries` | straight right | classic | generate variants | query pack candidates |
| `queries-codeql` | `queries` | `codeql` | straight right | classic | compile / run | execution |
| `pi-core` | `pi_extension` | `core` | routed dashed | classic | tools / approval | Pi is an adapter, not a dependency |
| `codeql-artifacts` | `codeql` | `artifacts` | routed down | classic | emit trace / SARIF | durable artifacts |
| `artifacts-golden` | `artifacts` | `golden` | straight right | classic | replay | regression corpus |
| `golden-gates` | `golden` | `gates` | straight right | classic | differential | fix-version check |
| `gates-reusers` | `gates` | `reusers` | straight right | classic | publish | reusable CI result |
| `gates-core` | `gates` | `core` | green feedback loop | classic | fail → repair model | bounded repair loop |

## Semantic Relations And Flow

| id | source | target | meaning | direction/cardinality | visual evidence |
| --- | --- | --- | --- | --- | --- |
| `flow-main` | input evidence | Core | typed evidence is transformed into a query model | 1 → 1 | gray arrow chain |
| `flow-query` | Core | Query Pack | Core emits exact/variant/exploratory candidates | 1 → 3 | blue result rows |
| `flow-exec` | Query Pack | CodeQL | candidates are compiled and executed against DB | N → 1 | execution arrow |
| `flow-artifact` | CodeQL | Artifacts | execution produces durable trace and SARIF | 1 → 1 | down arrow |
| `flow-verify` | Artifacts | Golden / Gates | results are replayed and checked | 1 → 1 → 1 | bottom pipeline |
| `flow-reuse` | Gates | CLI/CI/Other Agents | validated result is reusable outside Pi | 1 → N | green release arrow |
| `flow-repair` | Gates | Core | failed validation yields bounded model repair | 1 → 1 feedback | green loop |
| `flow-pi` | Pi Extension | Core | session/tools/approval invoke Core ports | adapter → core | dashed side edge |

## Icons And Images

| id | bbox x,y,w,h | meaning | exact/approx/missing | replacement plan |
| --- | --- | --- | --- | --- |
| `sparkle_core` | 1280,335,40,40 | agent/controller focus | editable glyph approximation | use `✦` with purple ink |
| `db_icon` | 2130,220,70,70 | CodeQL database | editable primitive approximation | cylinder from ellipse + body |
| `doc_icon` | 150,245,35,35 | patch/vulnerability document | editable primitive approximation | folded-corner document |
| `loop_icon` | 1310,215,90,50 | bounded repair loop | semantic unicode/curve approximation | green curved edge plus `repair` label |
| `pi_sparkle` | 2310,250,35,35 | Pi interaction marker | editable glyph approximation | purple `✦` |
