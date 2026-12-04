# Product Metarepository

A metarepository gives people and agents the context they need to start a task: identify the product, find the current requirements, verify the source revisions of its code, and understand the acceptance criteria. A shared Store holds requirements and changes. Code, checks, and releases remain in the code repositories.

**Video correction.** The skill setup scene was recorded with an earlier version of OpenSpec. In the course version (2.3.0), run this command from the root of the code repository:

```sh
openspec init --tools claude,codex --scope project
```

Learning example: product <code class="meta-token">a</code>, two code repositories (<code class="meta-token">web</code> and <code class="meta-token">api</code>) and a shared Store <code class="meta-token">product-specs</code>. The code repositories point to the Store and do not keep their own specs/ or changes/ directories. In OpenSpec, this is store-only mode. The metarepository and the Store are separate Git repositories. The names <code class="meta-token">meta-repo</code>, <code class="meta-token">a</code>, <code class="meta-token">web</code>, <code class="meta-token">api</code>, <code class="meta-token">product-specs</code> and <code class="meta-token">EXP-001</code> are placeholders. Replace them with real names.

Store is an OpenSpec mechanism for requirements shared across code repositories. The rest is a team working agreement: keep context and links in the metarepository, shared requirements in Store, and pinned service versions in the product record (see [“How the product team works”](s4-team.html)).

**What you will learn.** You will locate your product, its source of requirements and decisions, and the verified code version for each service. You will link the change requests in order: requirements first, code next, and archive last.

**Before you start.** Complete the preparation guides [Markdown and Git](p2-git.html) and [SDD and OpenSpec](p3-sdd.html). You will need a task link, the addresses of the metarepository, Store, and code repositories, and access to them. The example does not provide a public working <code class="meta-token">meta-repo</code> . Ask the organizer for its address and access.

## Five concepts {#purpose}

**Product** — a business entity defined by its users, tasks, and boundaries. A product <code class="meta-token">a</code> includes components <code class="meta-token">web</code> and <code class="meta-token">api</code>; it is not the same as any single repository.

**Code repository** — a Git repository for one component's source code, branches, tests, CI, rules, and merge requests. The <code class="meta-token">web</code> and <code class="meta-token">api</code> repositories are separate, so review, merge, and release approval happen independently. A monorepository combines multiple components in one Git repository. A metarepository can point to that repository too.

**Meta-repository** — shared context, working rules, and links between artifacts. It answers what is changing, why, and where the result lives, without keeping duplicate requirements or source code.

**Store** — a repository separate from the metarepository, holding specifications and changes shared by multiple code repositories. In this course, its name follows the convention `<продукт>-specs`. In the example <code class="meta-token">product-specs</code> is the single source of requirements for <code class="meta-token">web</code> and <code class="meta-token">api</code>.

**Workspace** — a contributor's local environment of directories, tools, and settings. It can contain the metarepository, Store, and code repository checkouts. Merely opening directories side by side does not synchronize them or grant an agent access. OpenSpec provides a workset for this arrangement, described below.

## How the product, code repositories, and Store fit together {#map}

<figure class="meta-diagram" aria-label="Product metarepository a, two code repositories, and a shared requirements Store">
  <div class="meta-root">
    <h3 class="meta-token">meta-repo</h3>
    <p>Product context <code class="meta-token">a</code>, rules, and links: README.md, AGENTS.md, CONTEXT.md, product.yaml, services.lock.yaml.</p>
  </div>
  <div class="meta-branches">
    <article class="meta-branch">
      <div class="meta-scope"><h3>Product <code class="meta-token">a</code></h3><p>Components <code class="meta-token">web</code> and <code class="meta-token">api</code>.</p></div>
      <p class="meta-link">Context and criteria come from the metarepository. Code and releases live in the code repositories.</p>
      <div class="meta-repo"><h3>Code repositories</h3><p><code class="meta-token">web</code> and <code class="meta-token">api</code>: each has its own SHA, MR, and checks.</p></div>
    </article>
    <article class="meta-branch">
      <div class="meta-scope"><h3>Store <code class="meta-token">product-specs</code></h3><p>A separate Git repository: openspec/specs and openspec/changes.</p></div>
      <p class="meta-link">Each code repository points to this Store in <code>openspec/config.yaml</code>.</p>
      <div class="meta-repo"><h3>One source of requirements</h3><p><code class="meta-token">web</code> and <code class="meta-token">api</code> read the same specs. There is no second copy.</p></div>
    </article>
  </div>
  <figcaption>One product, two code repositories, and one Store. The metarepository provides context and links. OpenSpec does not run clone, pull, or push for you.</figcaption>
</figure>

The links show context handoffs and traceability. The <code class="meta-token">web</code> and <code class="meta-token">api</code> repositories each have their own revisions, MRs, and evidence.

## Store setup and connection {#store}

Use Store when requirements are shared across multiple code repositories. With a single code repository, it is unnecessary. The `openspec/` directory in the repository is enough. That is OpenSpec's default mode.

By course convention, create one Store per product. Keep a single `store:` entry in each code repository, and register the Store once on each machine.

**Create the Store once. One person does this.** Create Store outside any other Git repository. Inside another repository, `openspec store setup` stops with this error `Store setup path is inside another Git repository`. In the terminal:

```sh
openspec store setup product-specs --path ~/openspec/product-specs
```

When prompted with `Create this store?`, press Enter. Then expect `Store ready: product-specs`, `OpenSpec root: ready`, `Registry: registered`.

**Push the Store to GitLab.** In GitLab, create an empty project `product-specs` without a README and copy its Clone with SSH address. In a terminal, add that address as the remote:

```sh
git -C ~/openspec/product-specs remote add origin <адрес>
```

Then push the first commit:

```sh
git -C ~/openspec/product-specs push -u origin HEAD
```

**Connect the Store on another machine.** In GitLab, open `product-specs` → Code → Clone with SSH and copy the address. In a terminal, clone the Store:

```sh
git clone <адрес> ~/openspec/product-specs
```

Register the checkout:

```sh
openspec store register ~/openspec/product-specs
```

You will see: `Store registered: product-specs`, `Registry: registered`.

**Connect the code repository.** From the root of the code repository, create the configuration directory:

```sh
mkdir -p openspec
```

Add the store: line:

```sh
printf 'store: product-specs\n' > openspec/config.yaml
```

The organizer installs skills for the team's tools once. For Claude Code and Codex, run this from the root of each code repository:

```sh
openspec init --tools claude,codex --scope project
```

Verify that the CLI reports `Config: openspec/config.yaml (exists)`. The `--scope project` flag keeps skills in the working copy. Without it, a new installation places them in the home directory.

1. Open a merge request in the code repository with `openspec/config.yaml`, the `.agents/skills/` directory, and the contents of `.claude/skills/`. The CLI creates links to the skills there, or copies them if symbolic links are unavailable. Check that each skill’s `SKILL.md` file opens.
2. After cloning, colleagues register the Store on their computers. They get the skills from Git.
3. Before updating, run `openspec update --dry-run`. The skill set is determined by your machine's profile. Review with the team which project skills the CLI will add, update, and remove. Updating project skills leaves global skills as they are. If the plan includes the note `Legacy OpenSpec artifacts were found`, review the cleanup plan too: `openspec update --dry-run --force`.
4. If the list matches the plan, run `openspec update`, inspect the changes in Git, and open a separate merge request. If the CLI asks where to keep the skills, choose `Keep in this project`. If you make this choice, include `openspec/config.yaml` with `skillsScope: project` in the merge request. If the CLI proposes moving or deleting files outside the list, check with the team first.
5. If, after `Kept` the CLI lists `/opsx` version 1.x commands inside the repository; they differ from the generated files and may contain team changes. Move any needed instructions into a skill before deleting these files in the same MR. Files the CLI describes as `in your home folder` are not part of the merge request. Before deleting them, check whether other projects need them.

**Create the first change from the code repository.** The `store:` line directs the command to the Store:

```sh
openspec new change exp-001-export
```

You will see: `Using OpenSpec root: product-specs (…)` and `Created change 'exp-001-export' at …/product-specs/openspec/changes/exp-001-export/`.

**Push the change to the Store.** Until you commit and push the change, it exists only in your checkout and colleagues cannot see it. Commit the change on a separate Store branch and push it to the server. In step 5, open a merge request for the requirements from this branch. In a terminal, create the branch:

```sh
git -C ~/openspec/product-specs switch -c change/exp-001-export
```

Add the change to a commit:

```sh
git -C ~/openspec/product-specs add openspec/changes/exp-001-export
```

```sh
git -C ~/openspec/product-specs commit -m "feat: exp-001 export"
```

Push the branch:

```sh
git -C ~/openspec/product-specs push -u origin change/exp-001-export
```

In GitLab, open a merge request from this branch into `main` Store.

**Check the Store:**

```sh
openspec store doctor product-specs
```

You will see: `OpenSpec root: ok`, `Metadata: ok`, `Issues: none`.

**Two cautions.** Add the `store:` line before running `openspec init`: otherwise, init will create its own `specs/` and `changes/`, and OpenSpec will report `…declares store 'product-specs', but this directory is a real OpenSpec root; the declaration is ignored.`

Use one checkout directory per Store on each machine. A second Store clone or worktree with the same ID cannot be registered (`already registered … One checkout per store id`). Switch between the requirements and archive branches in that one checkout. Code repositories on your machine read whichever Store branch is currently checked out.

OpenSpec Store support is in beta, so commands and formats may change between versions. OpenSpec does not fetch or push the Store itself. Before work, run `git pull`, then commit and `git push`.

You can open the Store and code repository in one VS Code or Cursor window with `openspec workset create` and `openspec workset open`. A workset is OpenSpec's term for this workspace and is also in beta. Opening worksets in Claude Code and Codex is currently disabled.

OpenSpec selects its root in this order: an explicit `--store`, then the repository's own `specs`/`changes` repository, then the `store:` line, then the machine's `defaultStore`.

