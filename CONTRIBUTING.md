# Contributing

Changes come in as pull requests. Anyone can send one. The course text is written in
Russian. English and Hebrew come from phrase catalogs in `scripts/i18n/`: when you change Russian text, update
the matching catalog entries too, or `npm test` reports Russian text left on an English page. Some pages and examples keep
ready-made English (`.en.md`) and Hebrew (`.he.md`) files beside the Russian ones; change those as well, and in an
English file link to the English version of another file (`other.en.md`); `npm test` checks it. The Russian
steps are in the [README](README.md#как-внести-правку).

## Steps

1. Fork the project and branch from `main` (`course/<what-you-change>`).
2. Set up: Node.js from `.nvmrc`, then `npm ci`. What else the tests and hooks need is in the table below.
3. Change the sources (`docs/pages/sdlc-development/`, layout in the [README](README.md)).
4. Check: `npm test`, `npm run typecheck`, `npm run build:site`, then `npm run preview` and open the pages you changed. When every task of a change in `openspec/changes/` is ticked, archive it with `npx --yes @fission-ai/openspec@2.3.0 archive <name> --yes`; `npm test` fails until you do. A new capability arrives with a placeholder Purpose: replace it in `openspec/specs/<name>/spec.md`, or `npm run spec:check` fails.
5. Commit with Conventional Commits, for example `docs(guides): add result check to stage 2`.
   The `lefthook` hooks check lint, format and types when you commit, the message with commitlint, and run the tests
   before a push; do not bypass them.
   The `corp-guard` hook compares changes with the maintainer's stop list, which is not in the repository.
   The pre-push site check also reads the maintainer's private internal-name fingerprints
   (`~/.config/customdev-learning/internal-names.sha256`, or the file named in `CORP_GUARD_FINGERPRINTS`).
   Without them, set `export CORP_GUARD_STOPLIST=none`: the hook says it was skipped, the site check says
   internal names were not checked, and the maintainer checks the change instead.
6. Open a pull request to `main`. Say what changed, which page to look at and how you checked it.

## What the machine needs

| For | What you need |
|---|---|
| Build and view the site | Node.js from `.nvmrc`, `npm ci`, then `npm run build:site` and `npm run preview` |
| `npm test` | Google Chrome or Chromium: pages are checked in a headless browser (`puppeteer-core`, no browser is downloaded). Set `CHROME_PATH` for a browser in a non-standard place. Also `ffmpeg` and `ffprobe` for the audio tests, Python 3 for the hook tests, and `gitleaks` for the hook tests. The page width tests at 320 and 390 px measure text in Inter, the first font of the site's stack (package `fonts-inter` on Linux); on macOS without Inter they measure SF Pro |
| Commit (`lefthook` hooks) | Node.js for the TypeScript `corp-guard` and Python 3 for its standard-library `re` adapter |
| Rebuild the landing overview v6 source | Python 3 with Pillow (`PIL`) for the JPEG crop; Pillow preserves the source JPEG quantization tables and subsampling |
| Push (pre-push hook) | [gitleaks](https://github.com/gitleaks/gitleaks). The hook repeats all checks, including three Stryker mutation runs, and takes about 15 minutes |

The same source checks, mutation runs included, run in GitHub Actions on every pull request ([checks](.github/workflows/checks.yml)).
Only the local hooks run the `corp-guard` check and read the internal-name fingerprints.

## What is accepted

- Fixes to texts, steps, examples and mistakes in the guides; new learning material on the course topic.
- Fixes to the build and the checks.

## What is not accepted

- Passwords, tokens, personal data, internal exports, material from private projects (see [docs/BOUNDARIES.md](docs/BOUNDARIES.md)).
- Screenshots with real names, accounts and session URLs.
- Changes to the license or the authorship terms: the maintainer decides them.
