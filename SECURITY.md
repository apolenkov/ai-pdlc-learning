# Reporting a vulnerability

This repository holds the course site, its build and check scripts, and learning material.
Examples of what counts as a vulnerability here:

- a lesson step that makes a learner put a secret, a token or personal data into Git, a message
  to an agent or a URL;
- a link that leads to a foreign or replaced resource instead of the course page;
- a published page that runs content it should not, or a build script that does so with
  repository content;
- a workflow that gets more permissions than its job needs.

Report it through the [private GitHub form][report]. Name the file and line or the lesson step,
what happened and how to repeat it. Do not publish details before the fix. Remove secrets and
personal data from anything you attach.

The answer and the discussion of the fix stay in the same private report. The fix lands in `main`.

[report]: https://github.com/apolenkov/ai-pdlc-learning-site/security/advisories/new
