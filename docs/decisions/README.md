# Decisions

Architecture decision records. The records are written in Russian; this page says in English what each one decided.

| Record | Decision | Status |
|---|---|---|
| [2026-10-10](2026-10-10-open-learning-public-boundary.md) | All learning material (course, guides, examples, media, the analyst standard) is open. Team pages behind a password, corporate skills and internal data stay in a private repository. The site is static, so the check of the built output replaces runtime checks. | Accepted by the owner, 10.10.2026 |
| [2026-10-15](2026-10-15-blocking-quality-gates.md) | Quality checks run automatically and fail the job. Updated 06.12.2026: the checks run again in CI, now as GitHub Actions workflows `checks`, `pr-title` and `pages`; the local pre-push hook stays. | Accepted |
| [2026-10-16](2026-10-16-architect-review-by-signal.md) | The course teaches that an architect is called by a signal (data, integrations, security, performance) with an `@` mention in the merge request, and the answer is a `design.md` in the change folder. | Accepted by the owner, 16.10.2026 |
| [2026-11-24](2026-11-24-help-reference-in-course.md) | The help pages (roles and glossary) are generated in this repository (`scripts/help-reference/`, `npm run help:build`), not in a private one. | Accepted by the owner, 24.11.2026 |
