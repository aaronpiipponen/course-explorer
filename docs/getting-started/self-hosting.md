# Self-hosting

Self-hosting runs a copy as containers on a Linux host and serves its site through either serve mode.

## The stack

A host needs Docker Engine with the Compose plugin, an account that writes `/var/run/docker.sock`, and Git.

`docker-compose.yml` at the checkout root is a working copy materialized from `examples/docker-compose.yml`. It defines the instance's services under the Compose project `course-explorer-<instance key>`: the database with pgvector, the embedding service, the site, the administration backend, the feedback sender and the same-machine worker.

Every service declares `restart: unless-stopped`, so Docker starts it again after a host reboot unless an operator stopped it.

The embedding service and the four server services `web`, `admin`, `sender` and `worker` share the host network namespace. The site's loopback bind, the console's loopback bind and the embedding service's loopback listener are the host's. The site reaches the database and the embedding service through the configured host and port values.

`scripts/self-host.sh up` builds and starts the instance's services, and `scripts/self-host.sh down` stops and removes its containers and network. [Starting, stopping and updating a copy](/docs/operations/server-containers.md#starting-stopping-and-updating-a-copy) lists the services, the profile-gated additions and the data both keep.

`up` starts a copy whose working files are present. A fresh checkout runs the example workflow first. The real-database workflow runs after the example workflow, because it needs the working files that workflow writes and the running database and embedding services.

[The image targets](/docs/operations/server-containers.md#the-image-targets) states what each image carries, and [mounts](/docs/operations/server-containers.md#mounts) states what each container sees.

## The two serve modes

The example setup asks the serve mode, and the mode decides the proxy arrangement.

| Mode | What the setup writes | What the proxy does |
|---|---|---|
| `local` | No site file. The site's address defaults to `http://localhost:<web_port>/`. | Nothing starts. Any external site address belongs to the operator's own proxy. |
| `domain` | `sites/<instance_key>-<checkout_hash>.caddy`, holding the domain from `app_url` and the instance's loopback site port. | The project starts when it is absent, and the running proxy reloads. |

A running copy changes its published site with the two publication verbs. Both require `--shared-root` or `COURSE_EXPLORER_SHARED_ROOT`, and that directory must be the same directory as `ADMIN_SHARED_ROOT` in `config/database.toml`. The verbs use the configured instance key and site address and the supplied shared directory:

```bash
scripts/self-host.sh publish --shared-root ~/.local/share/course-explorer
scripts/self-host.sh unpublish --shared-root ~/.local/share/course-explorer
```

`publish` reads `WEB_APP_URL` and writes the checkout's `sites/<instance_key>-<checkout_hash>.caddy` with the instance's loopback site target. It starts the proxy project when it is absent and reloads it. It refuses an absent address, a loopback address and an address that carries a port, as a domain-mode setup does.

The checkout hash is the first 12 lowercase hexadecimal characters of the SHA-256 digest of the Docker host's resolved checkout path, so two checkouts of one university on one host publish separate site files.

`unpublish` deletes that one site file and reloads a running project. `up` and `down` leave the site file alone. Each command prints one report of the configured site address and whether that site is published.

> [!WARNING]
> Remove any file named `sites/<instance_key>.caddy` before publishing from a host that holds one. Caddy imports every `.caddy` file in `sites/`, so a file outside the checkout key pattern loads beside the checkout's own file for the same domain.

The console is never a proxy site in either mode. It binds `127.0.0.1` at `ADMIN_WEB_PORT` and answers its exact `ADMIN_WEB_ORIGIN`, so the operator reaches it through their own HTTPS proxy in front of that loopback port.

A domain-mode address is an HTTPS address outside loopback without an explicit port. The preflight reads the host's listening table on the configured bind address and the wildcard address, or on every address when none is configured. A listener on port 80 or 443 that the running proxy does not hold refuses the run, because this account holds no capability that binds a port below 1024.

## The machine-wide site proxy

One Caddy container serves every published site on the host, from one Compose project in the machine-wide shared directory. `ADMIN_SHARED_ROOT/proxy/` holds the project, and a domain-mode setup creates or adopts it and starts it.

`PROXY_BIND_ADDRESS` in `config/database.toml` optionally names the one IPv4 or IPv6 address the proxy binds. An absent value lets it listen on every host address. Each site file carries the configured address in a `bind` line, and `publish` rewrites the instance's site file, so a changed value reaches the proxy at the next `publish`.

[The machine-wide site proxy](/docs/operations/site-proxy.md) states the image, the mounts, the volumes, the capabilities and the reload.

## Removing a public site

Run the command to remove this checkout's site file from the running proxy.

```bash
scripts/self-host.sh unpublish --shared-root ~/.local/share/course-explorer
```

The command removes only this checkout's site file and reloads a running proxy. Every other site serves throughout, and running `publish` again restores the site.

It touches no instance container or data, so stopping the instance is a separate step:

```bash
scripts/self-host.sh down --shared-root ~/.local/share/course-explorer
```

A reload that Caddy refuses leaves the sites it already serves in service, so one bad site file never stops the other sites.

## Several instances on one server

Each checkout is one instance, and its `INSTANCE_KEY` names one university and one curriculum source. The key derives the Compose project `course-explorer-<key>`, every container name, the volume namespace and the built database image.

Each instance therefore owns its own database volume, data directories, dataset state and four ports, and two instances choose different keys and different ports. Each instance starts and stops independently through its own bootstrap. A stopped instance retains its volume, databases, dataset pointers and ingested data.

[The instance resources](/docs/operations/first-run-setup.md#the-instance-resources) states the derived names, and [the shared directory](/docs/operations/first-run-setup.md#the-shared-directory) states the one machine-wide path they share.

## Update a running copy

Run every command from the checkout root.

1. Back up the databases an update migrates: the served curriculum database and the feedback application store.

   | Value | Where it comes from |
   |---|---|
   | `PROJECT` | The instance's Compose project. |
   | `DATABASE` | The Selected entry's `database_name` in the listing below, on an enrolled site. |
   | User | The value of `POSTGRES_USER` in `config/database.toml`. |
   | Feedback database | The value of `FEEDBACK_POSTGRES_DB` in `config/feedback.toml`. |

   For a site with no Selected dataset, `DATABASE` is `POSTGRES_DB` in `config/database.toml`, which the listing prints as `bootstrap_database`.

   The example configuration sets `POSTGRES_DB` and `POSTGRES_USER` to `course_explorer` and `FEEDBACK_POSTGRES_DB` to `course_explorer_feedback`. A backup file name may carry a date of the reader's choice.

   ```bash
   docker exec PROJECT-admin-1 python scripts/admin.py datasets list
   mkdir -p data/backups
   docker exec PROJECT-db-1 pg_dump --username course_explorer --format custom DATABASE > data/backups/curriculum.dump
   docker exec PROJECT-db-1 pg_dump --username course_explorer --format custom course_explorer_feedback > data/backups/feedback.dump
   ```

   [Manual cleanup](/docs/operations/datasets.md#manual-cleanup) lists and deletes the files under `data/backups`, and [Dataset, snapshot, and backup](/docs/operations/datasets.md#dataset-snapshot-and-backup) defines the terms.

2. Take the updated source.

   ```bash
   git pull
   ```

3. Bring the working files in line with the changed templates.

   Compare each file in `examples/config/` and `examples/docker-compose.yml` with the site's own copy under `config/` and at `docker-compose.yml`. Add keys the example file carries and the site's copy lacks, remove keys the example file drops, and keep the site's own values. `git diff` of `examples/` between the revision the site runs and the checked-out revision shows what changed.

   A required key that the site's copy lacks fails the settings read and stops the site from starting. `config/wiki.json` selects the pages the site build compiles, and a listed page whose path moved or is missing fails the site build. A site that has not chosen its own pages copies `examples/config/wiki.json` to `config/wiki.json`:

   ```bash
   cp examples/config/wiki.json config/wiki.json
   ```

4. Deploy the updated checkout.

   ```bash
   scripts/self-host.sh deploy
   ```

   The bootstrap builds the administration setup image from the checkout, and the deployment runs inside it. It refuses while a stage is not idle, before it builds any service image.

   The deployment runs these steps in order:

   1. It builds and starts the database and embedding services.
   2. It enrolls the served dataset.
   3. It migrates the served dataset and builds its serving artifacts.
   4. It upgrades the feedback application store.
   5. It builds and starts the site and administration containers, a sender that is already running and a same-machine worker.
   6. It proves both HTML shells.
   7. It prunes the superseded artifact builds.

   [The deploy command](/docs/backend/interfaces/self-host-and-deploy-commands.md#the-deploy-command) lists each step as the command prints it.

   `--skip-artifacts` is for a change that touches neither the serving artifacts nor the data. The enrollment and migration steps run as they do otherwise, no artifact build runs, and no prune step appears.

   A failed deployment stops at its first failing step and reports the failure. It records the enrollment it completed. The steps after the failure change no container and no image, and a step that did not change a container or image leaves it as it is. [First-run troubleshooting](/docs/operations/first-run-troubleshooting.md#failures-that-leave-work-in-place) states the retained work.

### An example or bootstrap site

An example or bootstrap site takes the same deploy command.

- A bootstrap state root leaves the configured database unenrolled when its name is `EXAMPLE_POSTGRES_DB`, migrates that database and writes the example serving artifacts.
- A bootstrap state root whose `POSTGRES_DB` differs from `EXAMPLE_POSTGRES_DB` enrolls that database as Selected and follows the Selected steps.

### A configuration-only change

A change that touches only configuration needs no deployment. Restart the container that reads the changed configuration.

```bash
docker restart PROJECT-web-1
docker restart PROJECT-admin-1
```

The site container reads the updated subsystem files and the current artifact build at its next start. [Serving state](/docs/backend/interfaces/serving-state.md) and [Web supervisor](/docs/backend/interfaces/web-supervisor.md#startup-and-validation) state what the supervisor resolves and opens before it forks its workers. A restart is also what makes an in-place change to the served data visible to the browser. The administration container reads its own settings at its next start, and the console's own rebuild and restart actions do the same for the console.

### A changed proxy file

A changed proxy file reaches its container through a start, and a changed site file reaches the running Caddy through a reload. The proxy project's Compose file is `proxy/docker-compose.yml` under the configured `ADMIN_SHARED_ROOT`, which the example file sets to `~/.local/share/course-explorer`:

```bash
docker compose --file ~/.local/share/course-explorer/proxy/docker-compose.yml up -d --wait proxy
docker compose --file ~/.local/share/course-explorer/proxy/docker-compose.yml exec -T proxy \
  caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile --address unix//tmp/caddy-admin.sock
```

`scripts/self-host.sh publish --shared-root ~/.local/share/course-explorer` rewrites the configured instance's site file, starts the proxy project and reloads it, so it takes a changed site address into service. A changed `WEB_APP_URL` reaches the instance's site file at the next `publish`. [Starting, stopping and updating a copy](/docs/operations/server-containers.md#starting-stopping-and-updating-a-copy) states the one Compose bridge and the single-service re-create.

## Where the reference is

- [Configuration](/docs/backend/configuration.md#subsystem-keys) states every key of the web and administration files.
- [The administration password](/docs/operations/setup-and-preflight.md#the-administration-password) states the account command and its prompts.
- [Console access and records](/docs/operations/admin-console/access-and-records.md) states sign-in, the lock and the command log.
- [Server containers](/docs/operations/server-containers.md) states the images, the mounts, the rebuilds and the update detail.
- [Machine-wide site proxy](/docs/operations/site-proxy.md) states the proxy project, its container and its reload.
