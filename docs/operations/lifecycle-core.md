# Lifecycle core

The lifecycle core owns the one detached five-action lifecycle that the ingestion, embedding, translation, and inference stages all share.

## The contracts

`src/course_explorer_admin/lifecycle.py` holds the algorithm and every DTO of the lifecycle contract. The DTOs are frozen and closed, so an unknown field fails a load.

| Symbol | Role |
|---|---|
| `LifecycleSession` | The immutable receipt of one session: `session_id`, `stage`, `revision`, `identity_sha256`, `options`, `created_at`. |
| `LifecycleState` | The one mutable current state: `session_id`, `lifecycle`, `requested_action`, `process`, `progress`, `work_complete`, `owned_services`, `worker`, `active_seconds`, `running_since`, `error_type`, `failure`, `stop_failure`. |
| `LifecycleStatus` | The operator projection. It adds `interrupted` to the lifecycle values and carries `superseded_session_id`, `items_per_second` and `eta_seconds`. A start that supersedes an idle session names the superseded identity. |
| `Stage` | The protocol each adapter implements: `name`, `services`, `temporary_services`, `retains_after_stop`, `server_worker_module`, `select_options`, `identity_sha256`, `initial_progress`, `require_prepared`, `require_database`, `reserve`, `unreserve`, `run`, `release`, `finalize`. |
| `LifecycleContext` | The handle a detached worker uses: `read_state`, `admit`, `checkpoint`, `record_worker`, and `failure_step`. |
| `StageOptions` and `StageProgress` | Discriminated unions on `kind`, one variant per stage. |
| `LifecycleFailure` and `FailureStep` | The content-free failure breadcrumb and its closed step vocabulary. |

`StageProgress` carries one progress type per stage:

- `IngestionProgress` holds its capture and verification counts and the count of period memberships a completed normalization dropped.
- `EmbeddingProgress` holds its reconciled, pending, completed, failed, and generated counts and its last measured pace.
- `TranslationProgress` and `InferenceProgress` hold the last mirrored worker status.
- `InferenceProgress.preparation` holds the server-side preparation step.

## One immutable receipt and one current state

`stage_state_root(stage)` resolves the configured root for each stage and appends `current`. The four keys are `INGESTION_CONTROLLER_STATE_ROOT`, `EMBEDDING_CONTROLLER_STATE_ROOT`, `TRANSLATION_CONTROLLER_STATE_ROOT`, and `INFERENCE_CONTROLLER_STATE_ROOT`. The administrative root is `ADMIN_STATE_ROOT`.

- `state.json` is the single mutable record. Every write goes through `write_lifecycle_state`, which publishes one canonical JSON line atomically at mode 0600 through the file writer in `course_explorer.administration`.
- `<root>/<session_id>/session.json` is the immutable receipt of one session, written once under the same critical section that reserves the stage. `session_directory` derives and validates the session path, accepting only a 32-character lowercase hexadecimal identity, and the caller that reserves the session creates the directory at mode 0700.
- A superseded idle session moves to `<stage controller dir>/superseded-<session_id>/`, holding `state.json` and a `session/` directory with its receipt.
- `read_lifecycle_state` returns `None` for an absent state file. That means a fresh root, and never completeness.

## Identity and compatibility

`local_stages.stage_identity_sha256` hashes the stage name, a stage configuration hash, the Working `postgres_db`, and the options. `ingestion_configuration_sha256` covers the effective source facts, the request shape and academic-year values, and the normalization policy. The operational request tuning, including the request interval, is outside it, so a university change changes the identity and pacing does not. `embedding_configuration_sha256` covers the embedding runtime settings. The translation and inference adapters supply their own configuration hashes.

`_require_compatible` runs when a start continues a retained session and when resume re-arms one. It compares the retained receipt's `identity_sha256` with `stage.identity_sha256(session.options)`. For a retained ingestion session it also calls `require_retained_ingestion_manifest`, which re-reads the retained manifest, requires a regular non-symlink file, and compares its SHA-256 with the recorded one. That comparison is the one manifest check before a continued or resumed ingestion action. A resume refused for a changed identity names `start` in its message. Only an idle incomplete start supersedes the retained session.

`_start_action` decides in this order:

1. An absent state creates a fresh session.
2. A live owned process or a completed state returns the current status.
3. An idle state whose work is complete or whose stage does not retain work creates a fresh session.
4. An idle state with pending work whose identity does not match this device selects the fresh session's options and takes its reservations, moves the current session aside, and creates a fresh session.
5. Anything else passes the compatibility check and continues the retained session.

## Locks, intent, and checkpoints

`mechanics.exclusive_action_lock(root, controller_name=..., blocking=...)` creates the mode-0700 root and its mode-0600 `controller.lock` when absent, then takes an exclusive `flock`. `create=False` leaves an uninitialized root untouched for a read-only caller. Every state writer takes the lock, so the detached worker and the foreground commands serialize on one file.

Three persistent reservations coordinate the work that spans checkouts or machines. `course_explorer_admin.machine_locks` owns them.

- The checkout reservation belongs to one checkout and covers all four preparation stages, Copy to Working, Working migration and deletion, and the app rebuild.
- The server reservation covers ingestion and embedding across the instances of one server.
- The worker reservation covers translation and inference across the instances that use one worker.

The three files are `ADMIN_SHARED_ROOT/locks/checkout-<instance_key>-<checkout_hash>.lock`, `server.lock` and `worker.lock`. A checkout hash is the first 12 lowercase hexadecimal characters of the SHA-256 digest of the Docker host's resolved checkout path, which a host process and the checkout's containers share. Two checkouts of one university on one host therefore hold separate checkout locks. Every record holds the owning instance key, operation and session id. The reservation is the file itself: no timestamp, lease, process identity or history is stored.

A refused attempt names its holder. An acquire or a release that finds another owner refuses with `<name> reservation is held by <operation> in <instance_key>`. A one-shot acquire that finds its own owner refuses with `<name> reservation is already held by <operation> in <instance_key>`. A file without a complete owner record refuses with `<name> reservation file is incomplete or unreadable; remove it after confirming its operation is gone`.

When the owner is gone, read the held record and release that exact record, or delete the one file once its operation has stopped.

`read` takes the lock name and the instance key, with the operation argument the command grammar requires. It prints the held record and prints nothing when no file exists. The release names the record's instance key, operation and session id, and it omits the session id when the record holds none.

The command reads the shared root of the host that runs it, so run it on the host that holds the file.

```bash
uv run python -m course_explorer_admin.machine_locks read worker <instance_key> <operation>
uv run python -m course_explorer_admin.machine_locks release worker <instance_key> <operation> <session_id>
```

`acquire` and `release` print nothing, and a release of a file that names a different owner raises.

A start and a resume take a session's reservations. The stop releases them after finalization and, for a remote stage, after the verified return. A pause, a worker reconnect and an automatic reboot release none of them.

A failed start that published no state, or a state naming another session, releases its own reservation before the failure is raised. A failed start whose published state names its session holds the reservation, and the stop path releases it. A one-shot reservation refuses a file another call left behind, and only its own completed operation or the operator releases it.

`_publish_starting` reads the current state once and requires exact equality with `expected_state`. A different snapshot refuses without retry or merge. The fresh session directory and receipt are created inside the same critical section. `_set_intent(stage, root, action, preserve_stop=True)` is what pause uses, so a pause and a checkpoint leave a pending stop in place.

`LifecycleContext.admit` is the read-only run-intent check a stage calls before the next unit, retry, or request. `checkpoint` replaces the progress and the accumulated active seconds under the lock. `record_worker` replaces only the worker ownership record while preserving intent.

## The detached worker and its owner

`_self_process_record` records the invoking command as the owner. `_launch_and_wait` spawns `python -m <stage.server_worker_module> <stage> <session_id>` with `start_new_session=True`. It writes standard output and standard error to `runner.out` and `runner.err` in the session directory for every stage except inference, and to the null device for inference. It then publishes the child's `mechanics.OwnedProcessRecord`, which binds the PID to the kernel boot identity and the exact argv.

`mechanics.owned_process_is_alive` proves ownership by boot identity and an exact command-line match. A dead PID, an empty command line, or a record from an earlier boot is not live. A live PID whose command line differs from the record raises instead of being signaled.

`course_explorer_admin.worker` is the detached bootstrap. It takes the lock, checks that it is the recorded owner and preserves the requested intent. It publishes `running`, or `starting` for inference until its checkpoints show a running worker, and delegates once to `stage.run(context)`.

Its terminal publication writes `completed`, or `stopped` or `paused` from the recorded intent, or `failed` with `lifecycle_failure(context.failure_step, exc)`. The stage adapters set `context.failure_step` before each phase, so a failure names the phase that was executing.

## The status projection

`read_lifecycle_status` reads the state, its single named receipt, and the liveness of the exact owned process, and writes nothing. `_project_lifecycle` returns `interrupted` when the recorded lifecycle is `starting` or `running` and the process is not live. `_status_from_state` drops the session identity for an `idle` state while keeping the progress. `_rate_eta` derives the rate and the projected remaining time per progress variant. An inference status takes its active seconds from the mirrored worker and excludes the preparation steps.

## Local and remote adapters

`local_stages.IngestionStage` and `local_stages.EmbeddingStage` implement the protocol for the two stages that run on the machine that runs the administration command. Both use `course_explorer_admin.worker` as their `server_worker_module`, request the `db` service, and retain their work after a stop.

The embedding adapter adds `embedding` to `services` and `temporary_services`. Its `require_prepared` validates the pinned artifact file against `EMBEDDING_ARTIFACT_SHA256`. `run_ingestion_command` prunes every raw capture run that the idle state does not retain, through `local_stages._cleanup_ingestion_raw`.

`remote_stages.RemoteStage` extends the same core with worker bring-up, the detached worker run, the progress mirror, the foreground release hook for pause, and the foreground finalize hook for stop. Translation uses `course_explorer_admin.translation.controller_worker` as its `worker_module`, and inference uses `course_explorer_admin.inference.controller_worker`. The adapter tracks the worker lifecycle values in `_RESUMABLE`, `_RESUME_ACCEPTED`, `_PAUSE_ACCEPTED`, `_STOP_ACCEPTED`, `_FINALIZE_ACCEPTED`, and `_CLEANUP_ACCEPTED`. `_mutation_with_reconcile` retries a lost mutation acknowledgment by reading the real status first.

`mechanics.compose_prefix` builds one Compose bridge for both hosts. A command that runs on this host asks for `interpreter=True`, so the bridge starts in the interpreter of the running command. The default `uv run` form belongs only to a command that another host runs, whose executable path and environment are its own.

`WorkerResources` records only what the session created or started, and each bit is monotonic so an ordinary retry never repeats an upload or a start. The transport in `src/course_explorer_admin/transport.py` owns the worker helpers, and `WorkerRecovery` bounds one episode of retries. `WorkerAvailabilityError`, `WorkerConnectionLost`, and `WorkerRecoveryCancelled` carry the outcome.

## Stop, finalize, and failure evidence

`_stop_action` runs one ordered sequence and records a `FailureStep` before each phase:

- the session read (`session`)
- the intent (`intent`)
- the exit wait (`await_exit`)
- the stage finalize (`finalize`)
- the owned services (`services`)
- the local runner logs (`local_cleanup`)
- the idle publication (`idle`)

`_unload_temporary_services` clears `owned_services` and the dead process record only after the release succeeded, so a failed release leaves ownership and the recoverable state in place.

A remote run records `capture`, `launch`, `status`, and `reboot`. A remote finalize records `transport`, `bring_up`, `worker_finalize`, `return`, `worker_cleanup`, `release`, and `local_cleanup`. The finalize stops and finalizes the worker session, returns and retains the returned database when the worker reports `imported`, uploads the server receipt, calls the worker cleanup, releases the owned resources, and unlinks the local scratch with `_unlink_local_scratch`. `_publish_stop_failed` persists the `stop_failure` record, and only a completed stop clears it.

The loaded-model clock and the restart handshake live in `src/course_explorer_admin/reboot.py`. `WorkerGpuClock` opens and closes loaded segments. `checkpoint` publishes a `WorkerGpuCheckpoint` at a completed unit or a committed failed generation attempt, and `worker_gpu_reboot_due` reads the record without writing it. `src/course_explorer_admin/runtime.py` owns the model child through `OwnedWorkerRuntime` and exposes the activation protocol through `WorkerInferenceRuntime`. `mechanics.model_request_scope` bounds one model request with a real elapsed-time alarm on the main thread.

## Safe output

`commands.format_operator_error` emits only the exception class name and, for a `CalledProcessError`, the integer return code. `commands.operator_guidance` returns fixed text per operation. `commands.REPORT_SCOPE` and `commands.worker_origin_notice` are the two fixed notices. `lifecycle.lifecycle_failure` extracts the step, the class name, and an available status from a `CalledProcessError`, a `WorkerAvailabilityError`, or any other exception, and stores nothing else.

## Where to change behavior and its tests

The table names the owner and tests for each behavior.

| Behavior | Owner | Tests |
|---|---|---|
| The five-action algorithm, the state and receipt schemas, the projection, and the idle raw pruning calls | `lifecycle.py`, `local_stages.py` | `tests/admin/test_lifecycle.py` |
| The lock, the process runner, liveness, the timeout budget, and the Compose prefix | `mechanics.py` | `tests/admin/test_mechanics.py` |
| The checkout, server and worker reservations and their files | `machine_locks.py` | `tests/admin/test_mechanics.py::test_machine_reservations_are_persistent_and_owner_guarded`, `tests/admin/test_remote_lifecycle.py::test_remote_reservation_round_trip_refuses_a_foreign_owner_and_releases_its_checkout`, `tests/admin/test_rebuild.py::test_rebuild_is_refused_while_a_preparation_holds_the_checkout` and `tests/admin/test_dataset_database.py::test_copy_to_working_preserves_the_served_source` |
| The remote bring-up, launch, mirror, release, and finalize order | `remote_stages.py` | `tests/admin/test_remote_lifecycle.py` |
| The menu, the dispatcher, the reports, and the safe failure presentation | `commands.py`, `cli.py` | `tests/admin/test_operator_menu.py`, `tests/admin/test_operator_commands.py` |
| The loaded-model clock and the restart handshake | `reboot.py` | `tests/admin/test_checkpoint_reboot.py` |
| The owned model child and the mode switch | `runtime.py` | `tests/admin/test_runtime.py` |
| The file, clock, and path primitives | `course_explorer/administration.py` | `tests/administration/test_administration.py` |

A stage adapter implements the `Stage` protocol and delegates to the one core. A change to the state or receipt schema belongs in `lifecycle.py` with the closed DTO. A change to an adapter's product decisions belongs in that adapter instead.
