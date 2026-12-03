## Where the source of truth lives {#sources}

| Details | Primary location | What the metarepository stores |
| --- | --- | --- |
| Request, priority, status | Jira or the current tracker | Link, identifier, and clarified context |
| Accepted requirements | Store <code class="meta-token">product-specs</code>: `openspec/specs` in the commit | Link to the Store and requirements commit; do not duplicate the text |
| Source code, tests, CI, and MRs | Code repositories <code class="meta-token">web</code> and <code class="meta-token">api</code>, each with its own | Links, branches, and SHAs for each service |
| Significant decision | ADR owned by the decision maker | Shared ADR or link to the product ADR |
| Verification and release outcome | CI, MR, and release system for each service | Concise conclusion, revision for each repository, and links |

If the product already has a metarepository or Store, keep requirements and decision history there. A new repository needs only a pointer to the source and its owner. The active specification remains in the Store. If the metarepository already has `openspec/`, you can make the metarepository itself a Store with `openspec store register <путь> --yes`, where `<путь>` is the metarepository root. The command creates the file `.openspec-store/store.yaml`, which must be committed. This short extract points to the source, revision, and purpose. It does not become a second canonical version.

## Minimal structure {#structure}

```text
meta-repo/                     # контекст, правила и ссылки
├── README.md                  # куда идти и как начать задачу
├── AGENTS.md                  # порядок работы и границы контекста
├── CONTEXT.md                 # границы продукта и словарь
├── skills/                    # общие проверенные инструкции
├── product.yaml               # владельцы продукта и ссылки
├── services.lock.yaml         # репозитории web и api, проверенные SHA
├── intents/                   # замыслы задач
├── decisions/                 # только общие решения
└── evidence/                  # выводы и ссылки по задаче

product-specs/                 # store: отдельный Git-репозиторий
├── .openspec-store/store.yaml
└── openspec/
    ├── specs/                 # действующие требования
    └── changes/               # предложения и архив изменений

web/                           # репозиторий кода
├── openspec/config.yaml       # store: product-specs
└── …                          # исходники, тесты, CI, свои правила

api/                           # репозиторий кода
├── openspec/config.yaml       # store: product-specs
└── …
```

This is a flat layout for one product. Each code repository has its own address, branches, tests, CI, and SHA. `products/<p>/` holds context and links only; do not create a Store there. `openspec store setup` cannot run inside another Git repository, and the product Store is a separate repository named `<продукт>-specs`. The names `product.yaml` and `services.lock.yaml`, along with their fields and update rules, follow this course convention. Repositories are linked through pointers, references, and standard Git operations. OpenSpec does not move or copy directories between repositories.

## README.md, AGENTS.md, and CONTEXT.md {#readme-agents}

- **`README.md` — where to go and how to start a task.** Product, context owner, links to the tracker, Store, and code repositories, and the first step.
- **`AGENTS.md` — working order and context boundaries.** Available directories, check commands, network access, write permissions, and which instructions to read in code repositories.
- **`CONTEXT.md` — product boundaries and vocabulary.** What the product includes and how to interpret its terminology. Read this in step 1.

`AGENTS.md` describes working rules but is not a security boundary. Restrictions come from filesystem permissions, executor settings, network access, and token permissions. Access to a code repository directory does not grant permission to `push`, merge, or release.

## Who prepares the entry point {#setup}

1. **Boundaries belong in the README and task record.** The context owner and links to the tracker, Store, and code repositories. The task ID identifies the product and services involved.
2. **Connect Store to the code repositories and workstations.** Create or connect <code class="meta-token">product-specs</code> using the steps in [“Store setup and connection”](#store), point to it in `openspec/config.yaml` and register it on each machine.
3. **Record the starting state in the task.** Addresses <code class="meta-token">web</code> and <code class="meta-token">api</code> and the full SHA of the verified commit for each repository: `main` is a moving pointer. Record a specific commit. Each repository has its own.
4. **Keep rules in AGENTS and settings.** Agree on directories, checks, network access, and write permissions. A rules file does not replace environment permissions.
5. **One task at a time with the product team.** The path from request to MR and acceptance evidence for each repository; no need to expand the structure in advance.
