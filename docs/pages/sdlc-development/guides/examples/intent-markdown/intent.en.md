# Export Filtered Rows to CSV

## Problem

The CSV includes **all** report rows even though the user filtered the report to show only the needed rows.

> User: “I filtered 120 rows, but the file has 4,000.”

## Boundaries

| Case | Expected result |
| --- | --- |
| The filter selects 120 rows | The CSV contains 120 rows and a header row |
| The filter selects no rows | The export button is disabled |
| More than 10,000 rows | The system asks the user to narrow the filter |

- Only export in Product A changes.
- Product B is *not affected*.

![The “Export to CSV” button above the report table](export-button.svg)

Example export file:

```csv
Дата;Сумма
01.10.2026;1200
```

```mermaid
flowchart LR
  F[Фильтр] --> N{Сколько строк?}
  N -->|0| D[Кнопка неактивна]
  N -->|до 10 000| C[Файл CSV]
  N -->|больше 10 000| S[Сузить фильтр]
```

## Before Approval

- [x] The problem is described in the user’s words
- [ ] The decision owner has confirmed the boundaries

## Task

`[PILOT-001](https://jira.example.invalid/browse/PILOT-001)`
