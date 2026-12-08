# How this project was made

All 31 pull requests merged up to `946a320` were merged from the maintainer's account
(`gh pr list --state merged --limit 100 --json mergedBy` lists them; later ones are not counted). Three of the four
[decision records](decisions/) are marked as accepted by the owner (the maintainer), with a date. Coding agents write
code and documents together with the maintainer. At commit `946a320` (2026-12-06), 42 of the 71 commits
on `main` carry a `Co-Authored-By: Claude` trailer. The trailer shows participation, not a share of the
code, so this text gives no share. Codex is named in the messages of three commits (`49b56de`, `008f9f1`,
`dff858b`); no commit carries a Codex trailer.

Since 2026-11-25 (#1, `d8cc8b2`) only merges of pull requests reach `main`; #1 to #32 are numbered, 31 merged,
one closed without merging. Since 2026-12-06 (#29, `6b13237`) the `checks` workflow runs the source checks on
every pull request and `pr-title` checks its title.

The [review rules](../REVIEW.md) ask for a reviewer separate from the author of the change, in a fresh context, and for
a model from another family when a model wrote the change. GitHub holds no review or comment on the merged
pull requests, so it does not show who reviewed what. Some change records list a review as a task, for example Codex in
[landing-route-film](../openspec/changes/archive/2026-11-23-landing-route-film/tasks.md).

Decisions are recorded in [docs/decisions/](decisions/). Three changed the direction of the project:

- [2026-10-10](decisions/2026-10-10-open-learning-public-boundary.md), accepted by the owner: all
  learning material is open and team material stays in a private repository. This repository follows from it.
  Its public history starts on 2026-11-23 with one commit of 5,193 files (`996bc80`); the earlier history
  lives in private repositories and is not public.
- [2026-10-15](decisions/2026-10-15-blocking-quality-gates.md): checks run automatically and a failure
  fails the CI run. On 20 and 27 October 2026, in GitLab before this repository was public, they moved from CI to
  a local pre-push hook. On 2026-12-06 they came back to CI as GitHub Actions workflows, because the hook does not run for a web-editor edit,
  a fork or `git push --no-verify`.
- [2026-11-24](decisions/2026-11-24-help-reference-in-course.md), accepted by the owner: the help pages
  (roles and glossary) are generated in this repository, not in a private one.

What did not go well. The first 19 commits on `main` (2026-11-23 and 2026-11-24) were pushed straight to
`main`, before the first pull request. Until 2026-12-06 a pull request ran only the `pages` workflow
(the site build and the checks of the built pages); the other checks ran in the local hook, which a web-editor
edit, a fork or `--no-verify` skips.
