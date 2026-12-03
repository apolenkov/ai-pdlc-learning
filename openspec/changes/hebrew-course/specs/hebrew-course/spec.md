## ADDED Requirements

### Requirement: Hebrew course route

The public site SHALL offer Hebrew on the same route as each Russian course page, retain the query and fragment on a language switch and render the translated text right to left. Code blocks and command examples SHALL retain their original content and left-to-right direction.

#### Scenario: Read a lesson in Hebrew

- **WHEN** a reader selects Hebrew on a lesson
- **THEN** the same lesson opens with Hebrew navigation, instructions and examples, including content rendered after page load.

### Requirement: Hebrew video tracks

Each public film SHALL provide Hebrew subtitles and chapter labels at the original times. Hebrew narration SHALL be added only when a Hebrew voice is available on Deepgram, the sample word error rate is at most 5%, and projected charges including samples fit within the approved budget.

#### Scenario: Hebrew voice is unavailable

- **WHEN** Deepgram offers no Hebrew voice
- **THEN** the Hebrew reader can view the existing film with Hebrew captions and chapter labels.
