## ADDED Requirements

### Requirement: Generated reference sources fit the course file budget
The help generator SHALL write HTML shells and parts of at most 20,000 UTF-8 bytes each. The course build SHALL assemble both pages at their existing URLs with byte-identical content.

#### Scenario: Regenerate both pages
- **WHEN** an author runs the help build from the course catalog
- **THEN** the shells and parts match the tracked sources and each fits the file budget

#### Scenario: Publish the reference pages
- **WHEN** the site build assembles the roles page and glossary
- **THEN** readers receive complete static pages with the original navigation, role cards, terms and links

#### Scenario: Catalog content outgrows a source
- **WHEN** any planned shell or part exceeds 20,000 bytes
- **THEN** generation reports the file and its size before writing the output
