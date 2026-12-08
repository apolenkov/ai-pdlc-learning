# intent-structure Specification

## Purpose

Define how the standalone intent checker identifies required fields in multilingual course documents and reports missing values.

## Requirements

### Requirement: Recognise complete field labels

The checker SHALL accept an exact field label at the start of a line or sentence and require its value on that line.

#### Scenario: Different or empty field

- **WHEN** the only matching text is the suffix of a longer label or a blank value followed by another line
- **THEN** the checker reports the missing field
