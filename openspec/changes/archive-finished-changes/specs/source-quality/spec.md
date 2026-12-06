## ADDED Requirements

### Requirement: Archive a change when all its tasks are done

`npm test` SHALL fail when a change in `openspec/changes/`, outside `archive/`, has at least one task and no open task. The message SHALL name the change and the command `openspec archive <name>`. A change with an open task, or without tasks, SHALL stay where it is.

#### Scenario: Finished change left among the active ones

- **GIVEN** every task of an active change is ticked
- **WHEN** `npm test` runs
- **THEN** it fails and names the change

#### Scenario: Change with an open task

- **GIVEN** an active change has one open task
- **WHEN** `npm test` runs
- **THEN** the check passes
