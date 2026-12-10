## Why

TASK-1338 applies the agreed repository rules to the public course. Python tools still power repository hooks and film workflows, while the course demo GIF is stored in Git even though GitHub Releases already hold the published media.

## What Changes

- Replace supported Python command-line tools with TypeScript while preserving their inputs, outputs, and media workflows.
- Remove only tools that have no documented or active consumer.
- Move the README demo GIF to the public `media-v1` release and link it by its verified release asset URL.
- Keep site screenshots, fonts, and files consumed directly by the site or film build in the source tree.

## Capabilities

### Added Capabilities

- `course-tooling`: TypeScript-based repository and film tools with compatible command-line behavior.

## Impact

Repository hooks, local film workflows, and the public README use the TypeScript tools or release asset. Site build inputs remain available at their current paths.
