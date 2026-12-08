## ADDED Requirements

### Requirement: Film rebuild regenerates chapter boundaries

The landing film rebuild SHALL derive chapter boundaries from the current scene durations after rebuilding voice assets.

#### Scenario: The first scene duration changes

- **WHEN** a voice rebuild changes the first scene duration
- **THEN** the second chapter starts at the updated cumulative scene boundary
