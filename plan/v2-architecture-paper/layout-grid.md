# Layout Grid

## Canvas

- width: 2350
- height: 1150
- scale assumption: fit-to-page at 100% with a 16:7-ish screenshot crop
- margin: 80 left/right, 70 top/bottom

## Grid Lines

| name | x | y | purpose |
| --- | ---: | ---: | --- |
| left margin | 80 | — | input panel boundary |
| stage left | 450 | — | main stage boundary |
| stage center | 1430 | — | title and core alignment |
| stage right | 2300 | — | main stage boundary |
| stage 1 top | — | 90 | stage 1 container |
| stage 1 bottom | — | 570 | stage 1 container |
| stage 2 top | — | 650 | stage 2 container |
| stage 2 bottom | — | 1040 | stage 2 container |
| caption baseline | — | 1100 | footer |

## Region Boxes

| id | x | y | w | h |
| --- | ---: | ---: | ---: | ---: |
| input_panel | 80 | 120 | 330 | 860 |
| stage_1 | 450 | 90 | 1850 | 480 |
| stage_2 | 450 | 650 | 1850 | 390 |
| evidence | 500 | 165 | 540 | 300 |
| core | 1090 | 280 | 410 | 180 |
| queries | 1550 | 165 | 390 | 300 |
| codeql | 1990 | 220 | 190 | 190 |
| pi_extension | 1180 | 475 | 230 | 80 |
| artifacts | 500 | 730 | 330 | 250 |
| golden | 850 | 730 | 330 | 250 |
| gates | 1200 | 730 | 650 | 290 |
| reusers | 1870 | 770 | 380 | 170 |

## Repeated Components

| family | count | cell size | spacing | start x,y |
| --- | ---: | --- | --- | --- |
| query rows | 3 | 330×36 | 10px vertical | 1580,335 |
| gate rows | 4 | 560×28 | 7px vertical | 1305,840 |
| artifact rows | 4 | 250×28 | 12px vertical | 560,755 |
| golden rows | 4 | 250×28 | 12px vertical | 970,755 |

## Drawing Order

1. white canvas background
2. outer input/stage containers
3. semantic cards and row panels
4. connectors and feedback loop
5. text labels and highlight bars
6. editable primitive icons
7. caption and final accents
