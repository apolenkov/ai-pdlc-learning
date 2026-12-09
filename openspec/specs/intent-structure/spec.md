# intent-structure Specification

## Purpose

Define how the standalone intent checker identifies required fields in multilingual course documents and reports missing values.

## Requirements

### Requirement: Recognise complete field labels

The checker SHALL accept an exact field label at the start of a line or sentence and require its value on that line. A field value SHALL end at a line break or paragraph separator, including CR, LF, U+2028 and U+2029.

#### Scenario: Different or empty field

- **WHEN** the only matching text is the suffix of a longer label or a blank value followed by another line
- **THEN** the checker reports the missing field

#### Scenario: A Unicode separator ends a field

- **WHEN** an empty field is followed by text after U+2028 or U+2029
- **THEN** the checker reports the field as empty

### Requirement: Explain undefined measurement baselines

The stage1 checker SHALL require an explanation when a measurement says that its baseline is undefined. A following measurement field does not explain the undefined baseline.

#### Scenario: A following measurement is not the explanation

- **WHEN** a baseline says `До: не определено. Цель: 25 обращений`
- **THEN** stage1 reports the missing reason for the undefined baseline
