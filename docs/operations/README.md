# Operations

Operations covers the administration command, its four preparation stages, the state each stage holds, and the worker work that fills the Working dataset.

Start with [The operator menu](/docs/operations/operator-menu.md) to run a stage or a maintenance command, or with [First-run installation reference](/docs/operations/first-run-setup.md) to install a copy. Read [Server containers](/docs/operations/server-containers.md) for the images and mounts, [Datasets](/docs/operations/datasets.md) for the Selected and Working roles, and [Console access and records](/docs/operations/admin-console/access-and-records.md) for signing in to the administration console.

## The operator's surface

Every stage runs because an operator starts it. The entry point is `scripts/admin.py`, run either as the numbered operator menu or as one machine command. Both forms reach the same dispatcher. No stage starts itself, and the read-only web server cannot start, stop, or reach one.

Each stage acts only on the operator's request:

- A start continues work the stage retained from an earlier run, or begins a fresh session.
- A pause and a stop end the run at a durable boundary.
- A report reads the recorded state and stored data without changing anything.

The feature site backend, the administration backend and the same-machine worker run as containers from three targets of one Dockerfile. [Server containers](/docs/operations/server-containers.md) states the images, the mounts, the Compose bridge aliases, the Docker privilege and the restart contract of a stage child. The machine-wide proxy that publishes a domain-mode site is a separate Compose project. [Machine-wide site proxy](/docs/operations/site-proxy.md) states its container, mounts, capabilities and reload.

The command reads every registered configuration file and every key of the device-local environment file as those files hold them. It saves one key of one file through a writer that validates the whole candidate and leaves the file's comments as they are, so one save writes one key.

A saved file reaches a running process when that process next builds its settings. Restart the container of a serving process after a save that changes a bind, a port or a credential. [Configuration](/docs/backend/configuration.md#reading-and-writing-a-file) states the reads, the write and the precedence between the files.

## The two operator surfaces

An operator works through two surfaces. The numbered operator menu and the machine commands of `scripts/admin.py` run the administration command's fixed commands through its dispatcher. The [administration console](/docs/operations/admin-console/README.md) is a separate signed-in browser application with its own administration backend. That backend runs the administration command's fixed commands through the dispatcher, including the feedback commands, which the menu does not offer. Both surfaces run only the commands the administration command defines, and an operator supplies each command's values rather than command text.

| Tab | What it holds |
|---|---|
| [Dashboard](/docs/operations/admin-console/dashboard.md) | The serving state, the website, the host, the database and the embedding runtime |
| [Data preparation](/docs/operations/admin-console/data-preparation.md) | The ingestion, translation and embedding stages, their reports, and the embedding coverage and serving-artifact build |
| [Inference](/docs/operations/admin-console/inference.md) | The inference run, its reports and the per-target decisions |
| [Logs](/docs/operations/admin-console/logs.md) | The command log, the session and runtime log reads, and the usage report |
| [Settings](/docs/operations/admin-console/settings.md) | The configuration editor, the feature switches, the dataset roles and their actions, the backup cleanup, the two rebuild scopes and the worker provisioning |
| [Feedback](/docs/operations/admin-console/feedback.md) | The stored feedback submissions, their configured answers and images, their current publication outcome and issue link, and named local deletion |

The Settings tab holds the [Dataset roles](/docs/operations/admin-console/dataset-roles.md) panel.

A feedback submission travels through its own path, outside the four preparation stages. The anonymous form writes it to the separate feedback application store. A separately scheduled sender publishes at most one opted-in submission per activation to the configured GitHub repository. The sender runs as the Compose `sender` service, which makes one bounded publication attempt every 60 seconds. The console reads the stored records and recorded outcomes from the feedback application store. [Feedback publication](/docs/backend/feedback-publication.md) states the rendering, the single attempt and the recorded outcomes.

Sign-in and the administration session belong to the administration backend. The administration lock is the file `data/admin-web/lock` that three consecutive failed sign-ins create, and an operator clears it by deleting that file.

The command log holds the fixed commands the backend ran and its sign-in, failed sign-in and lock events. The request records are the web server's lines, and the usage report summarizes one window of hours. [Console access and records](/docs/operations/admin-console/access-and-records.md) states the admission order, the sessions, the lock and both records.

The three `config` machine commands list the registered files, read one file, and save one key. The Configuration entry runs the same three. Only `config set` writes, and it validates the whole candidate through one writer that preserves the comments of the file. [Setup and preflight](/docs/operations/setup-and-preflight.md#configuration) lists the commands and the entry.

A manual cleanup deletes one named dataset or backup file. [Datasets](/docs/operations/datasets.md#manual-cleanup) states its commands and refusals. The account password is set by one fixed command over the hidden terminal. [Setup and preflight](/docs/operations/setup-and-preflight.md#the-administration-password) states the entry and its prompts.

The app rebuild and the administration rebuild are separate scopes. A successful administration rebuild signs every operator out because the administration backend restarts. [Setup and preflight](/docs/operations/setup-and-preflight.md#the-two-rebuild-scopes) states both scopes and their confirmations.

## The four stages

The four stages of the preparation path fill the Working dataset. Two run on the machine that runs the administration command, and two run on the worker. A same-machine worker runs those two stages in the instance's worker container. One Compose command reaches it.

Each stage owns its own state and its own action lock. The stages therefore run independently of one another, and two actions on one stage are serialized.

| Stage | Runs on | Fills | Session retained after a stop |
|---|---|---|---|
| Ingestion | The machine that runs the administration command | Official courses, modules, versions, and prerequisite rules | Yes |
| Embedding | The same machine | Teaching-text chunks and their vectors | Yes |
| Translation | The worker | Translated teaching text beside the official text | No |
| Inference | The worker | Inferred prerequisites and equivalence groups | No |

A local stage reads and writes the Working dataset in place. A remote stage works on its own copy and returns it, so Working changes as one whole and Selected serves throughout. The [Operator menu](/docs/operations/operator-menu.md) drives all four, and [Stage lifecycle](/docs/operations/stage-lifecycle.md) states the actions and the durable state behind them.

## Lifecycle state and coverage

Two different facts describe a stage. Its [lifecycle](/docs/reference/glossary.md#administration) is the state of the stage itself: idle, starting, running, paused, stopped, completed, or failed. Its coverage counts the rows the stage has already stored, with the pending, completed, and failed counts of each part of the work.

The two facts are independent. A stop after the work finished returns the stage to idle and records the work as complete. A stop with partial coverage also returns the stage to idle, and the pending work is left for the next start.

A stage that reports an idle state therefore reports coverage as well. An idle state with pending rows is the ordinary state between two runs.

The [Catalogue summary](/docs/reference/glossary.md#administration) and the [Coverage report](/docs/reference/glossary.md#administration) are the read-only reports over that data. The [Operator menu](/docs/operations/operator-menu.md#coverage-and-summaries) lists them.

## The dataset roles

The web server and ordinary feature reads use the Selected dataset. The four stages use the Working dataset. Each role is one pointer under `ADMIN_STATE_ROOT`, and one receipt per dataset records its identity.

A state root with no pointer is bootstrap and serves the configured database directly. The stages refuse there because no Working dataset exists. A local stage writes Working, and its reports read Working, not the progress of a remote stage that has not returned.

## The worker round trip

A remote stage leaves the Working dataset as it is while it runs and changes it once at the verified return. [Worker sessions](/docs/operations/worker-sessions.md#pause-stop-and-the-return) and [Datasets](/docs/operations/datasets.md#the-return-and-the-working-role) describe that return.

The [Full-catalogue inference run](/docs/experiments/inference/full-catalogue-inference-run.md) development log covers a remote stage run that stopped part-way and resumed to a complete cycle. The [Curriculum capture and replay](/docs/experiments/runtime-storage-and-serving/curriculum-capture-and-replay.md) development log covers the capture and replay of a full catalogue.

## Derived files, served data and the web restart

Search and comparison subtract an [embedding hub](/docs/reference/glossary.md#capture-and-data-preparation) from every vector before measuring similarity. The hub files are computed from the served dataset and change when its chunk vectors change.

The build targets the Selected dataset, which is the configured database in bootstrap, and its hubs come from that dataset. `serving-artifacts` always writes the study fragments and the catalogue artifact. [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md#the-embedding-switch) states what each embedding mode writes. The embedding menu and the console preparation action run the same build for the served dataset.

The four preparation stages write Working. They change no served vector, artifact file or serving identity. A Working embedding run therefore needs neither a serving build nor a restart. The site serves new vectors only after its serving artifacts are built from the dataset it serves: the Selected dataset, or the configured database in bootstrap. A build over a Working receipt writes that dataset's artifacts without changing the Selected dataset or what the site serves.

The feature web server also bounds its reported dataset identity by the generation value it creates at start. The browser scopes its cached reads to that identity, so a restarted feature web server changes the identity a browser reads next.

A served dataset changes through one confirmed promotion. `PROJECT` is the instance's Compose project, for example `course-explorer-example`.

```bash
docker exec PROJECT-admin-1 python scripts/admin.py datasets copy-to-selected SOURCE_DATASET_ID --confirm-restart
```

The command copies the source, builds and verifies the copy, publishes it as Selected, re-creates only the site container and proves the served catalogue and its identity. A failed build switches nothing and re-creates nothing. A failed re-create or proof restores the previous selection, re-creates the site and proves the previous catalogue. The running site serves its opened artifact set and resolved Selected dataset until the re-create completes. [Datasets](/docs/operations/datasets.md#promotion-to-selected) states the confirmation, the refusals, the rollback and the preserved failed-copy resources.

Run `docker exec PROJECT-admin-1 python scripts/admin.py serving-artifacts --prune` after a successful restart. It removes the target database's obsolete or failed builds, the other year families' builds, and owned temporary outputs, including temporary files inside the kept build. The prune builds nothing and changes no table or `current` target. It leaves the active family's current build, unknown names and other database namespaces in place.

A standalone `serving-artifacts` build is the setup and maintenance action for the served dataset or a named `--dataset`. [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md#the-artifact-family-the-build-directory-and-the-embedding-directory) states which embedding directories the prune retains in each mode. [Self-host and deploy commands](/docs/backend/interfaces/self-host-and-deploy-commands.md#the-serving-artifact-command) states what a failed build restores, including the interrupted build that no `current` names and that `--prune` collects.

A deployment reuses a valid Selected dataset and enrolls the configured database on a bootstrap state root, unless that database is the configured example database. An enrolled site migrates the served dataset and builds its serving artifacts, and a bootstrap site migrates the configured database and writes the example artifacts. [The deploy command](/docs/backend/interfaces/self-host-and-deploy-commands.md#the-deploy-command) states the full sequence, and a deployment refuses before any build while a stage is running or not idle.

When a push to the main branch of `aaronpiipponen/course-explorer` passes the checks of its workflow, `deploy/deploy.sh` runs the checkout's `deploy` verb inside the administration image. That owner builds the database and embedding images and starts those services.

It runs that enrollment and the migration and artifact step its mode selects, and applies the feedback application store's migration chain. It then builds and starts the site and administration containers, a sender that already runs and the worker container on a same-machine host. It proves both HTML shells, and then prunes the superseded builds.

The restart is required because the supervisor resolves its settings bundle, opens the artifact set and creates the shared caches and the lookup projection before it forks its workers. Every worker inherits that set rather than opening it again. After a standalone build, re-create the site container so the supervisor resolves the built artifact set at its next start.

The site rebuild and the selected-dataset promotion both re-create it, and one Compose command re-creates it alone. [Web supervisor](/docs/backend/interfaces/web-supervisor.md) states the supervisor lifetime and the startup checks. The artifact command replaces no running worker and restarts no container.

The restart notifies no idle tab, so an in-place change to the served data reaches the browser on its next uncached read or reload. This holds for an enrolled site and for a bootstrap site that serves its configured database.

[Embeddings](/docs/backend/text-and-vectors/embeddings.md#the-hubs) describes the hubs, the centroids and the files, and the [Operator menu](/docs/operations/operator-menu.md#building-the-serving-artifacts) describes the build.

## Where to read next

The [First-run installation reference](/docs/operations/first-run-setup.md) states the setup workflows' prompts, inputs, working files, instance resources and addresses. [First-run troubleshooting](/docs/operations/first-run-troubleshooting.md) states their refusals and the work a failed run leaves in place.

The [Operator menu](/docs/operations/operator-menu.md) lists the numbered entries, the machine command behind each one, and what each entry needs before it runs. [Stage lifecycle](/docs/operations/stage-lifecycle.md) states the five shared actions, the durable states, the boundaries at which a pause or a stop takes effect, and how a failure recovers. [Lifecycle core](/docs/operations/lifecycle-core.md) describes the contracts and the detached process behind that behavior.

[Worker transport](/docs/operations/worker-transport.md) maps the modules that carry a worker session over the transport boundary, and [Worker dataset owners](/docs/operations/worker-dataset-owners.md) states the session lifecycle seam, the worker commands and the dataset owners behind the receipts, snapshots and rotation.
