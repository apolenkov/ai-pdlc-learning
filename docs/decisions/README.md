# Decisions

Architecture decision records. The records are written in Russian; this page says in English what each one decided.

| Record | Decision | Status |
|---|---|---|
| [2026-10-10](2026-10-10-open-learning-public-boundary.md) | All learning material (course, guides, examples, media, the analyst standard) is open. Team pages behind a password, corporate skills and internal data stay in a private repository. The site is static, so the check of the built output replaces runtime checks. The point about generated help pages was replaced by the 2026-11-24 record. | Accepted by the owner, 2026-10-10 |
| [2026-10-15](2026-10-15-blocking-quality-gates.md) | Quality checks run automatically and fail the job. Updated 2026-12-06: the checks run again in CI, now as GitHub Actions workflows `checks`, `pr-title` and `pages`; the local pre-push hook stays. | Accepted |
| [2026-10-16](2026-10-16-architect-review-by-signal.md) | The course teaches that an architect is called by a signal (data, integrations, security, performance) with an `@` mention in the merge request, and the answer is a `design.md` in the change folder. The specification header has a mandatory architecture review field, which the standard's validation checks. | Accepted by the owner, 2026-10-16 |
| [2026-11-24](2026-11-24-help-reference-in-course.md) | The help pages (roles and glossary) are generated in this repository (`scripts/help-reference/`, `npm run help:build`), not in a private one. | Accepted by the owner, 2026-11-24 |
| [2026-12-11](2026-12-11-single-course-source.md) | The course texts are edited only in this repository. The private build (`ai-pdlc-learning-build`, then `ucr-workspace/course-build`) keeps a generated mirror; `npm run course:sync` updates it and `course-source.json` pins the source commit and the SHA-256 of the mirrored tree. The site is published from this repository only. | Accepted by the owner, 2026-12-10 |
