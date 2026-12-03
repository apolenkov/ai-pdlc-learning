## Step 1. Find your product {#find-product}

Open `README.md` of the metarepository. At its root, read `CONTEXT.md` — product boundaries and vocabulary — and `AGENTS.md`, then in the product record `product.yaml` to find the owners and links. Make sure the task ID points to the right product and that the links to the Store <code class="meta-token">product-specs</code> and both code repositories, <code class="meta-token">web</code> and <code class="meta-token">api</code>, are available. If a link or owner is unknown, ask the organizer before working with code.

## Step 2. Check out the verified code version {#workspace}

Each affected code repository needs a verified revision: a shared Store and change ID do not replace its SHA. For analysis, use the selected code snapshot with read-only access for the agent. A detached `HEAD` alone does not prevent file changes; the execution environment enforces read-only access. Record the SHA for each repository.

For implementation, create a separate worktree inside the code repository. It uses that repository’s Git data; source files are not moved to <code class="meta-token">meta-repo</code>. The semantics of `worktree add -b` are described in [the Git documentation](https://git-scm.com/docs/git-worktree).

Go to the root of the code repository; run the following commands there.

```sh
cd /absolute/path/to/web
```

You will see the terminal prompt in the `web` directory; the command itself prints nothing.

Check that the commit in the task record is available locally. Replace the SHA value with the full SHA from your repository. The suffix `^{commit}` checks that the value is a commit, not a tag or branch.

```sh
git rev-parse --verify "<SHA>^{commit}"
```

You will see the same full SHA. An error `fatal: Needed a single revision` means the commit is not available locally; check the task record with the organizer.

Check the working copy status.

```sh
git status --short
```

You will see no output if there are no uncommitted changes.

List the repository’s working copies.

```sh
git worktree list
```

You will see one line `<путь> <короткий SHA> [main]` for each working copy.

Create a working copy at the verified commit.

```sh
git worktree add -b feat/exp-001-export .worktrees/exp-001-export <SHA>
```

You will see: `Preparing worktree (new branch 'feat/exp-001-export')` and `HEAD is now at <короткий SHA> <сообщение>`.

Confirm the new working copy has the same commit. The `-C` option runs the command in the specified directory without changing into it.

```sh
git -C .worktrees/exp-001-export rev-parse HEAD
```

You will see the same full SHA recorded in the task record.

Repeat for the second affected repository, using its own branch, path, and SHA. Get dependencies, run commands, and checks from that repository’s instructions; make sure its Git hooks work in the new worktree. The directory `.worktrees/` must be ignored according to the repository’s rules. After delivering the result, remove a clean worktree with `git worktree remove`; save any uncommitted changes and evidence first.

## Step 3. Fill in the task contract {#task-contract}

Copy the template into the change description. An empty required field means the work is not ready to start. Each affected code repository needs its own entry; one shared SHA does not fill them in.

```markdown
# EXP-001: <наблюдаемый результат>

Продукт: a
Исходный запрос: <ссылка на задачу трекера>
Владелец результата и ревьюер: <роли и согласованные участники>
Store требований: <адрес product-specs, полный SHA коммита с утверждёнными требованиями>
Контекст метарепозитория: <коммит>
Репозиторий кода web и исходный SHA: <адрес, полный SHA>
Репозиторий кода api и исходный SHA: <адрес, полный SHA>
Рабочая ветка и каталог: <для каждого затронутого репозитория: ветка, абсолютный путь>
Разрешено: <операции, каталоги, команды>
Приёмка: <проверяемые примеры и источник ожиданий по каждому репозиторию>
Пределы и остановка: <время, расходы, повторы, эскалация>
Результат: <по каждому репозиторию: MR, проверенный SHA, ссылки на проверки>
Выпуск: <по каждому сервису: версия и доказательство либо «ещё не выполнен»>
```

## Step 4. Prepare the change in OpenSpec {#change-example}

Example task `EXP-001`: the user needs to export only filtered rows to CSV. The web interface <code class="meta-token">web</code> starts the export, and the service <code class="meta-token">api</code> filters the rows and creates the file. There is one change across two code repositories, so each repository needs its own checks and merge.

**Agree on the Intent.** Keep the request and status in Jira. In the `intents/exp-001-export.md` record the problem, boundaries, and task link. Until the file is accepted in main, the Jira task links to it on the change branch. Intent is an additional artifact in this working agreement, not a required file in the standard OpenSpec schema.

**Prepare the change.** If the change has not yet been created in [“Store setup and connection”](#store), create it from the code repository checkout. The `store:` line directs the command to Store.

Next, an agent follows the [OpenSpec spec-driven schema](https://openspec.dev/docs/schemas/spec-driven) to prepare `proposal.md`, a delta specification in `specs/` and `tasks.md`. `design.md` is authored by the architect when required by the schema or when there is disagreement. EXP-001 affects two services, so a `design.md` is needed. Acceptance covers filtering, an empty result, and CSV format. There are no local `specs` and `changes` directories in the code repositories. The change and its archive live in Store.

**Push the change to Store.** Commit the change on a separate Store branch and push it. Until then, it exists only in your checkout. In step 5, open a requirements merge request from this branch. Commands for pushing the branch are in [“Store setup and connection”](#store)).

## Step 5. Link the change requests and confirm the outcome {#merge-requests}

**Link the change requests: requirements first, code next, and archive last.** The requirements request goes to Store <code class="meta-token">product-specs</code> and contains the proposed change and specifications. Submit code requests separately to each affected repository, <code class="meta-token">web</code> and <code class="meta-token">api</code>: they contain the code, tests, implementation tasks, a link to the approved requirements commit, and their own full SHA. The archive request goes to Store and is completed only after all code requests are merged.

The product owner approves the requirements. The tech lead accepts code changes in each repository. Approval and acceptance are distinct actions. If requirements change during implementation, review the affected context again.

**Complete the work in the agreed order.** For this example, first merge the verified code requests in both repositories. Then update the active Store specifications, change archive, and links to the final SHA of each repository in the archive request. After checking consistency, merge the archive request. The task remains incomplete between these merges.

Agree on this order before work begins. Store and code repositories do not support an atomic merge, and active specifications must not describe behavior that has not yet been implemented. A shared Store and change ID do not create one commit across all services.

**Confirm the release separately.** Merging code does not prove it works in the target environment. In `evidence/EXP-001.md` record the release version, verified commit for each service, CI links, and post-release acceptance outcome. If the release is delayed, record that clearly and keep the corresponding tracker status. The final report links the request, specification, code, and observed result.

<section id="lesson-check" aria-labelledby="handoff">

## Check the outcome {#handoff}

Another contributor should be able to find the original request, reconstruct the chosen context, and see what has been verified. Before handoff, check that links work, SHAs are recorded, both parts of the change are aligned, verification is distinguished from release, and open questions have owners. Keep concise conclusions and links in the metarepository. Store detailed logs in their designated system.

<ul class="check">
<li>The task identifies the product, its owner, the Store with canonical requirements, and the code repositories.</li>
<li>The contract records the Store commit, starting SHA for each repository, working branch, directory, permitted actions, and acceptance criteria.</li>
<li><code>rev-parse HEAD</code> in each working copy shows the agreed SHA for that repository.</li>
<li><code>openspec store doctor product-specs</code> shows <code>Issues: none</code>, and the change is in <code>product-specs/openspec/changes/</code> and has been pushed to GitLab.</li>
<li>The OpenSpec proposal describes behavior and verifiable scenarios. Its structure and meaning are checked separately.</li>
<li>The change requests are linked. Each service's code points to the commit with the approved proposal.</li>
<li>After implementation, active specifications and the Store archive are updated, and the final SHA for each repository is recorded.</li>
<li>The release outcome is confirmed separately or clearly marked as pending.</li>
<li>For an external requirements source, keep a pointer rather than creating a second canonical copy.</li>
</ul>

</section>

## Continue learning {#references}

- [Why we are changing the process and how analysis works](p1-zachem.html) — change goals, roles, and Intent.
- [Markdown, Git and collaborating in GitLab from scratch](p2-git.html) — branches, merge requests, and review.

- [How the product team works](s4-team.html) — roles, repository layout, permissions, and request template.
- [Requirements in the product context](s4-product.html) — the course learning path for analysts. Implementation and release are covered in the next stage.
- [What are SDD and OpenSpec](p3-sdd.html) — the approach, OpenSpec map, and analysis standard. Practice preparing a change in [“Prepare a change in OpenSpec”](s3-openspec.html).
- [Git worktree](https://git-scm.com/docs/git-worktree) — creating and cleaning up separate worktrees.
- [OpenSpec: spec-driven](https://openspec.dev/docs/schemas/spec-driven) — the standard change artifact schema.
- [OpenSpec: Stores](https://openspec.dev/docs/stores) — shared specifications and changes for multiple code repositories.

The learning example `standards/sdlc-analysis-standard/examples/product-meta/` keeps `openspec/` inside the metarepository. In this arrangement, the metarepository can also serve as the Store. To register it, see [“Where the source of truth lives”](#sources). The diagram above shows the metarepository and Store in separate repositories. Step 5 of the course uses the “metarepository = Store” arrangement (`sdd-credit-calculator-product-meta`).
