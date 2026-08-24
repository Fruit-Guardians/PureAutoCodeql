# Asset Ledger

## Exact Assets

| id | source | path | usage |
| --- | --- | --- | --- |
| `reference-style` | user-provided screenshot | `/var/folders/2z/ldqq73ps0z96pl_vz7y6j2p80000gn/T/codex-clipboard-9bad0dd9-1a53-4ba4-a003-f09993976738.png` | style and composition reference only; not embedded |

## Embedded Vector Icons

All icons are portable `data:image/svg+xml` vectors embedded in the `.drawio`; no external network or local file path is required at render time. The paths are compact adaptations of the MIT-licensed Tabler outline icon language bundled with `drawio-diagram-builder`. Each icon is now a child of its semantic card and sits inside the card header area.

| id | source family | visual meaning | color |
| --- | --- | --- | --- |
| `doc_icon` | Tabler `file-description` adaptation | vulnerability description / patch | red |
| `db_input_icon` | Tabler `database` adaptation | CodeQL database | blue |
| `pi_input_icon` | Tabler `plug` adaptation | Pi session / host connection | purple |
| `evidence_icon` | Tabler `search` adaptation | evidence inspection | blue |
| `core_icon` | Tabler `settings` adaptation | deterministic workflow controller | purple |
| `queries_icon` | Tabler `code` adaptation | generated CodeQL candidates | blue |
| `codeql_icon` | Tabler `terminal-2` adaptation | compile and execute queries | orange |
| `pi_extension_icon` | Tabler `plug` adaptation | Pi Extension adapter | purple |
| `artifacts_icon` | Tabler `archive` adaptation | durable run artifacts | orange |
| `golden_icon` | Tabler `target` adaptation | golden/regression cases | blue |
| `gates_icon` | Tabler `shield-check` adaptation | validation gates | green |
| `reusers_icon` | Tabler `terminal/api` adaptation | CLI, CI and Agent reuse | green |

## Editable Primitive Icons

| id | built from | fidelity notes |
| --- | --- | --- |
| `loop_icon` | curved connector + arrowhead | represents bounded repair loop |

## Approximations

| id | reference meaning | approximation | why |
| --- | --- | --- | --- |
| `handwritten-font` | playful paper-figure lettering | Comic Sans MS with Arial fallback | keeps text editable and available in diagrams.net |
| `icon-family` | small paper-figure semantic icons | compact Tabler-outline SVG adaptations | exact reference icon sources were not provided |

## Missing Assets

| id | reference meaning | blocking issue | user action needed |
| --- | --- | --- | --- |
| none | — | no blocking external asset | none |
