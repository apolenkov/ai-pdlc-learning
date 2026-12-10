## ADDED Requirements

### Requirement: Course tooling uses TypeScript

Course repository tools SHALL use TypeScript. A migrated tool SHALL preserve the existing command-line inputs and generated artifacts used by its documented workflows. The publication guard MAY invoke Python 3's standard `re` module for stop-list matching. The landing overview v6 source editor MAY use Python 3 with Pillow for its JPEG crop.

#### Scenario: A documented tool is migrated

- **WHEN** a Python tool has a documented or active consumer
- **THEN** the repository SHALL provide a TypeScript implementation with compatible inputs and outputs
- **AND** the consumer SHALL invoke the TypeScript implementation

#### Scenario: The publication guard evaluates stop-list rules

- **WHEN** the publication guard evaluates stop-list rules
- **THEN** the guard SHALL preserve Python regular expression matching and redaction for file and directory paths in pushed trees

#### Scenario: The landing overview v6 source editor crops a JPEG

- **WHEN** the editor rebuilds a cropped source image
- **THEN** the editor SHALL preserve the original JPEG quantization and subsampling

#### Scenario: Video tools are typechecked

- **WHEN** a contributor runs `npm run typecheck`
- **THEN** the project's strict TypeScript checks SHALL include all `video/**/*.ts` source and test files

### Requirement: Unused tools are removed only after checking references

The repository SHALL remove a tool only after confirming that no active workflow or documentation consumes it.

#### Scenario: A tool has no active consumer

- **WHEN** repository references and active workflow instructions contain no use of the tool
- **THEN** the tool MAY be removed

### Requirement: Release-backed README media is verifiable

Media moved from the README source tree to a GitHub Release SHALL be referenced by its release asset URL and verified by SHA-256.

#### Scenario: The README demo GIF is served from a release

- **WHEN** the README links to the demo GIF
- **THEN** the link SHALL resolve to the public release asset
- **AND** the downloaded asset SHALL match the recorded source SHA-256
