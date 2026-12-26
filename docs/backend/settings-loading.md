# Settings loading

The configuration layer loads each settings family from the subsystem files, the device-local environment file, and process overrides, and validates the values before use.

## Settings classes

Every class in the table below lives in `src/course_explorer/config/`, with one module per subsystem, and subclasses `ConfiguredSettings`. `src/course_explorer/config/inference.py` also defines `InferenceLocalVariantSettings`. That class subclasses `BaseModel` instead, types the `INFERENCE_LOCAL_VARIANTS` field, and carries each key's fit values, source model and artifact identity.

The Module column names the file that defines the class. The TOML file column names the runtime file that carries the class's keys, whose tracked template lives under `examples/config/`.

| Class | Module | TOML file | Purpose |
|---|---|---|---|
| `WebAppSettings` | `web.py` | `config/web.toml` | The one external app address shared by the administration App link and the feedback exact-site boundary, with its derived origin |
| `InstanceSettings` | `web.py` | `config/web.toml` | The one configured university instance key, its optional `INSTANCE_DISPLAY_LABEL` override and read-only `display_label` property, its mapped display metadata, its one source block and its curriculum source attribution statements |
| `WebSettings` | `web.py` | `config/web.toml` | The inherited app address, instance key and display label, loopback bind, process count and malloc arena cap, child respawn bounds, browser-drawing limit, compile piece limit, the two retained-cache byte regions, the four request-input bounds, and the three served feature switches |
| `UsageSettings` | `web.py` | `config/web.toml` | The retention window of the per-request usage records |
| `AdmissionSettings` | `web.py` | `config/admission.toml`, and `config/web.toml` for the shared `WEB_WORKERS` key | The front router's admission policy of the read-only API and the shared `WEB_WORKERS` worker count |
| `AdminWebSettings` | `admin_web.py` | `config/admin_web.toml`, and `config/web.toml` for the inherited app address, instance key and display label | Administration loopback bind, exact HTTPS origin, session lifetimes, the anonymous session creation limit, the command-log entry limit, the console poll interval, the GitHub repository address, the console's App link address and the site's display label |
| `DatabaseSettings` | `database.py` | `config/database.toml` | Curriculum PostgreSQL connection components, the configured example database name, and the administrative state root |
| `SharedStorageSettings` | `database.py` | `config/database.toml` | The machine-wide directory outside the checkout that the example workflow creates or adopts, as an absolute or home-prefixed path |
| `FeedbackSettings` | `feedback.py` | `config/feedback.toml` | The feedback application store connection and the attachment root |
| `FeedbackIntakeSettings` | `feedback.py` | `config/web.toml` for the inherited app address, `config/feedback.toml` for the destination and intake policy | The feedback site origin derived from the app address, destination repository and visibility, the two hourly submission allowances and the request body bound |
| `FeedbackDestinationSettings` | `feedback.py` | `config/feedback.toml` | The destination repository and visibility shared by the intake and sender families |
| `FeedbackSenderCredentialsSettings` | `feedback.py` | `config/feedback.toml` for the timeout, the environment file for `FEEDBACK_GITHUB_TOKEN` | The required sender token and the bound of one GitHub publication attempt |
| `FeedbackSenderSettings` | `feedback.py` | The destination and the credential families | The sender's destination, credential and attempt timeout composed together |
| `AdministrativeDatasetSettings` | `database.py` | `config/database.toml` for the dataset-role state root, `config/worker.toml` for the two database-name prefixes and the operation timeout | Dataset-role state root, the two derived database-name prefixes, and the database operation timeout `ADMIN_DATABASE_OPERATION_TIMEOUT_SECONDS` |
| `CaptureSettings` | `ingestion.py` | `config/curriculum.toml` | Raw capture location and checkpoint response count |
| `KoriSettings` | `ingestion.py` | `config/curriculum.toml`, and `config/web.toml` for the inherited instance key | The shared anonymous public request policy of every source family, batching, retry, pacing, and academic-year bounds, with the active source block's facts derived from the instance map |
| `NormalizationSettings` | `ingestion.py` | `config/curriculum.toml`, and `config/web.toml` for the inherited instance key | Current academic year and activity window, with the course-guide base derived from the instance map |
| `LocalLifecycleSettings` | `search.py` | `config/curriculum.toml` and `config/search.toml` for state roots, `config/worker.toml` for timing | Local stage state roots and bounded startup, polling, and stop policy |
| `EmbeddingRuntimeSettings` | `search.py` | `config/search.toml` | Loopback embedding runtime, generation chunking, and pinned artifact identity |
| `SearchSettings` | `search.py` | `config/search.toml` | Search tier order, the request policy of one search query embedding, comparison thresholds, recommendation policy, the route compact-node limit, the assumed course credit value and the Credits filter slider step |
| `TranslationSettings` | `translation.py` | `config/translation.toml` | Loopback translation runtime, model identity, the published or local artifact source, and generation limits |
| `TranslationControllerSettings` | `translation.py` | `config/translation.toml` for its own root and attempts, `config/worker.toml` for the connection base | Translation controller state root and health attempts |
| `InferenceSettings` | `inference.py` | `config/inference.toml` | Loopback generation runtime, the two local fit keys, and closed policy literals |
| `InferenceContextSettings` | `inference.py` | `config/inference.toml` | Multiview evaluation fields, the fusion rank offset, and the optional target and pool prompt field overrides |
| `InferenceSelectionSettings` | `inference.py` | `config/inference.toml` | Embedding pool depth and final candidate ceiling |
| `InferenceRerankSettings` | `inference.py` | `config/inference.toml` | Loopback cross-encoder runtime and its serving contract |
| `InferenceRerankInputSettings` | `inference.py` | `config/inference.toml` | Cross-encoder query and document bounds and text layout |
| `InferenceControllerSettings` | `inference.py` | `config/inference.toml` for its own root and attempts, `config/worker.toml` for the connection base | Inference controller state root and health attempts |
| `WorkerConnectionSettings` | `worker.py` | `config/worker.toml` for `WORKER_HOST_KIND`, `WORKER_SSH_TARGET`, `WORKER_WSL_DISTRIBUTION`, `WORKER_PROJECT_ROOT` and the connect timeout, `config/translation.toml` for `WORKER_HEALTH_INTERVAL_SECONDS` and `WORKER_STOP_TIMEOUT_SECONDS` | The worker host kind and connection shared by both remote stages |
| `WorkerGpuSettings` | `worker.py` | `config/worker.toml` | The GPU backend, its build target and the card index the model servers use |
| `WorkerSetupSettings` | `worker.py` | `config/worker.toml` | Expected worker repository origin and the setup timeout |
| `WorkerRuntimeSettings` | `worker.py` | `config/worker.toml` | Portable generation CPU thread geometry `WORKER_RUNTIME_THREADS` and `WORKER_RUNTIME_THREADS_BATCH` |
| `WorkerGpuRebootSettings` | `worker.py` | `config/worker.toml` | The shared checkpoint-reboot toggle and interval |

A code-owned default exists only where a field declares one. `EmbeddingRuntimeSettings` is the one embedding family, so the Compose environment file and a generation run load it without a dataset's serving artifacts. A similarity consumer receives its hub pair from the current serving artifact build, not from these settings.

The search command projects the query embedding request policy onto the embedding settings it loaded. `SEARCH_EMBEDDING_REQUEST_TIMEOUT_SECONDS` and `SEARCH_EMBEDDING_MAX_ATTEMPTS` of `SearchSettings` replace the loaded timeout and attempt count through `model_copy`. That projection is the only settings the one `EmbeddingProvider` of the request receives. The caller passes the opened build's catalogue hub beside the settings. `SearchSettings` validates both values before the copy, and the copy itself runs no further validation.

## The shared base and its file sources

`ConfiguredSettings` subclasses `pydantic_settings.BaseSettings` with `extra="ignore"`, an empty `env_prefix`, and `hide_input_in_errors=True`. Its `settings_customise_sources` returns the composed source tuple, in descending precedence:

1. `init_settings`, the constructor inputs.
2. `env_settings`, the process environment.
3. `LocalConfigurationSource`, the device-local `.env`.
4. The projected subsystem-file values, a callable that reads them through `configuration.read_public_configuration`.
5. Each field's own code default.

Each configurable field declares a `validation_alias`, and the alias is the configuration key. A field fixed in the code declares none, such as `embedding_dimension` on `EmbeddingRuntimeSettings`. The excerpt below shows the fields `WebSettings` declares, in addition to the inherited `WEB_APP_URL` and `INSTANCE_KEY` fields. The host and port validators follow them.

```python
class WebSettings(WebAppSettings, InstanceSettings):
    model_config = SettingsConfigDict(extra="ignore", env_prefix="")

    web_host: str = Field(validation_alias="WEB_HOST")
    web_port: int = Field(validation_alias="WEB_PORT")
    web_workers: int = Field(validation_alias="WEB_WORKERS", gt=0)
    web_malloc_arena_max: int = Field(validation_alias="WEB_MALLOC_ARENA_MAX", gt=0)
    web_respawn_exit_limit: int = Field(validation_alias="WEB_RESPAWN_EXIT_LIMIT", gt=0)
    web_respawn_window_seconds: int = Field(validation_alias="WEB_RESPAWN_WINDOW_SECONDS", gt=0)
    prerequisite_graph_max_elements: int = Field(
        validation_alias="PREREQUISITE_GRAPH_MAX_ELEMENTS", gt=0
    )
    prerequisite_graph_max_compiled_pieces: int = Field(
        validation_alias="PREREQUISITE_GRAPH_MAX_COMPILED_PIECES", gt=0
    )
    embeddings_enabled: bool = Field(validation_alias="WEB_EMBEDDINGS_ENABLED")
    inference_enabled: bool = Field(validation_alias="WEB_INFERENCE_ENABLED")
    prerequisites_enabled: bool = Field(validation_alias="WEB_PREREQUISITES_ENABLED")
    web_next_course_report_cache_bytes: int = Field(
        validation_alias="WEB_NEXT_COURSE_REPORT_CACHE_BYTES", gt=0
    )
    web_query_embedding_cache_bytes: int = Field(
        validation_alias="WEB_QUERY_EMBEDDING_CACHE_BYTES", gt=0
    )
    web_request_max_course_items: int = Field(validation_alias="WEB_REQUEST_MAX_COURSE_ITEMS", gt=0)
    web_request_max_identifier_length: int = Field(
        validation_alias="WEB_REQUEST_MAX_IDENTIFIER_LENGTH", gt=0
    )
    web_request_max_query_length: int = Field(validation_alias="WEB_REQUEST_MAX_QUERY_LENGTH", gt=0)
    web_request_body_max_bytes: int = Field(validation_alias="WEB_REQUEST_BODY_MAX_BYTES", gt=0)
```

`WEB_MALLOC_ARENA_MAX` requires a positive integer and is the number of glibc malloc arenas per web process. The launcher adds it to the child environment as `MALLOC_ARENA_MAX`, which glibc reads at process start. The front router and every forked worker inherit it. The example sets 2.

`PREREQUISITE_GRAPH_MAX_ELEMENTS` and `PREREQUISITE_GRAPH_MAX_COMPILED_PIECES` each require a positive integer. The first bounds the drawing elements one graph read reports. The second bounds the compiler calculation pieces one graph read may create.

`WEB_EMBEDDINGS_ENABLED`, `WEB_INFERENCE_ENABLED` and `WEB_PREREQUISITES_ENABLED` are required booleans with no code default, so a site states all three values in its own `config/web.toml`. The example file sets all three to `true`. The example workflow writes the embedding and inference switches to `false` into a checkout it prepares, and it writes the prerequisites switch on for the Sisu source family and off for every other family.

The four request-input bounds `WEB_REQUEST_MAX_COURSE_ITEMS`, `WEB_REQUEST_MAX_IDENTIFIER_LENGTH`, `WEB_REQUEST_MAX_QUERY_LENGTH` and `WEB_REQUEST_BODY_MAX_BYTES` each require a positive value. `web_request_body_max_bytes` is the bound the front router reads for every request body except the feedback submission. The feedback path reads its own bound, `FEEDBACK_MAX_REQUEST_BYTES` in `config/feedback.toml`.

The supervisor resolves one `ServingSettings` bundle, and every worker reads it instead of loading a family or resolving the pointer itself. The bundle holds the `WebSettings` value, the `SearchSettings` value, the `EmbeddingRuntimeSettings` value or `None` on a site with embedding features off, the configured academic year start, the resolved serving dataset, the `FeedbackIntakeSettings` value, the embedding configuration identity and the shared query-embedding client.

The identity and the client are `None` on a site with the embedding features off. The resolved dataset carries its connection settings and its serving identity. [Web supervisor](/docs/backend/interfaces/web-supervisor.md#startup-and-validation) states where the bundle is built, and [Serving state](/docs/backend/interfaces/serving-state.md) states what the dataset value supplies.

`WebAppSettings` declares the required `WEB_APP_URL` field with `validate_web_app_url`, and its read-only `web_app_origin` property returns that value without its optional root slash. The validator strips that one slash and delegates to `_require_exact_origin` with the loopback-HTTP allowance. So the address is one root HTTP or HTTPS address with no credentials, wildcard, whitespace, query or fragment, and HTTPS is required unless the hostname is `localhost`, `127.0.0.1` or `::1`.

The value is kept as it is spelled for the App link, while the property supplies the exact origin. `WebSettings`, `AdminWebSettings` and `FeedbackIntakeSettings` subclass it, so one alias serves all three consumers and `CONFIGURATION_SETTINGS_FAMILIES` needs no separate base entry.

`InstanceSettings` declares the required `INSTANCE_KEY` field. `universities.toml` at the repository root is the sole finite table from a key to the university's English and Finnish display names, its source block, its curriculum source attribution statements and its language policy. The language policy holds the ordered official languages, the display fallback per interface language, the translation priority map and the inference language/origin list. The loader in `src/course_explorer/instance.py` reads the table at package load and converts its arrays and tables to the metadata types.

It rejects:

- a missing required value
- an unknown source family or variant
- a missing or doubled source block
- an empty period list
- a period that does not end after it starts
- a malformed language policy

Each entry carries exactly one source block. The four kinds hold different fields:

- A `SisuSourceMetadata` block holds the Kori base, the university root identity, the first academic year and the course-guide base.
- A `PeppiLegacySourceMetadata` block holds the API origin, the guide origin, the discovery variant, the published curriculum periods and the course-page templates indexed by language.
- A `PeppiPsgSourceMetadata` block holds the API origin, the guide origin, the published academic years and the course-page template.
- A `GuideSourceMetadata` block holds the guide origin, the fetch variant, which is `plain_http` or `headless_browser`, and the published one-year periods.

The `source_attribution_en` and `source_attribution_fi` fields hold one attribution statement per language for the footer, and the features response transports them under `source_attribution`.

The validator refuses a key outside the map with a key-only error. It rejects a malformed policy or a missing or doubled source block at the map boundary. The read-only `university` property returns the mapped metadata.

`WebSettings`, `AdminWebSettings`, `KoriSettings` and `NormalizationSettings` inherit the family, so both serving processes and the ingestion families read the same key, and `load_instance_settings()` loads it alone for setup generation.

`language_policy_overrides()` returns only the official-language and translation-priority values and canonicalized inference pairs that differ from the Finnish/English baseline. A default entry therefore adds nothing to a compatibility identity. The inference cycle and retained-session fingerprints read only `inference_language_policy_overrides()`, which selects the official-language list and canonicalized inference pairs. Translation priority belongs to the translation fingerprint.

The map also holds each university's default target and pool prompt field selection. It names each entry's study-plan import script and the formats the site offers. The loader rejects:

- an unknown script or format
- a repeated format
- a format outside the entry's source family
- a configured script without its platform's capture format
- a capture format without its script

`InferenceContextSettings.resolved_target_fields` and `resolved_pool_fields` return an instance's optional override or the map default. `prompt_field_policy` adds the selection to the inference cycle and retained-session identities only when it differs from the name, content and outcomes baseline.

`KoriSettings` reads the active source block's facts through read-only properties. `kori_base_url`, `university_id` and `kori_first_academic_year` return the Sisu block's values and raise one clear error when the configured entry has no Sisu block. `first_academic_year_start` returns the Sisu block's first year for that family and the first mapped period start of the configured Peppi legacy, Peppi PSG or guide family otherwise. `NormalizationSettings` reads the active block's guide base through the mapped `course_guide_base_url`.

Those values are therefore outside every settings source: a constructor value or a process value cannot replace them. A change of `INSTANCE_KEY` is the one way to change the source an instance reads. `KoriSettings` declares the remaining request policy, including `KORI_REQUEST_INTERVAL_SECONDS`, which requires a positive finite number of seconds.

`KORI_REQUEST_INTERVAL_SECONDS` is the minimum delay between source request starts across every concurrent request. The Sisu client holds one lock and the monotonic time of its last request start. The configured interval therefore applies to a retry and to a parallel batch in the same way. The Peppi legacy, Peppi PSG and guide clients hold the monotonic time of their last request start alone, and each waits out the interval before a request starts.

`AdminWebSettings` declares `ADMIN_WEB_HOST`, `ADMIN_WEB_PORT`, `ADMIN_WEB_ORIGIN`, `ADMIN_WEB_SESSION_IDLE_MINUTES`, `ADMIN_WEB_SESSION_MAX_HOURS`, `ADMIN_WEB_ANONYMOUS_SESSION_LIMIT`, `ADMIN_WEB_ANONYMOUS_SESSION_WINDOW_SECONDS`, `ADMIN_WEB_COMMAND_LOG_LIMIT`, `ADMIN_WEB_POLL_SECONDS` and `ADMIN_WEB_REPOSITORY_URL`. It also inherits `WEB_APP_URL` and `INSTANCE_KEY`.

The host validator reuses the loopback predicate, and the port validator reuses the TCP-port predicate. The two session lifetimes, the anonymous-session count and window, the log limit and the poll interval must be positive. `ADMIN_WEB_ORIGIN` must be one exact `https://` origin whose spelling equals `https://` plus its parsed netloc. `ADMIN_WEB_REPOSITORY_URL` is one HTTPS GitHub owner and repository address.

`LocalConfigurationSource` subclasses `EnvSettingsSource` and replaces only the value mapping, reading `configuration.read_local_configuration`. `read_public_configuration` selects exactly the aliases a class declares and reads no other file.

Inside a candidate configuration block the hook checks `configuration.candidate_settings_sources` before the marker. The returned sources are:

- the constructor inputs
- a `LocalConfigurationSource` that reads the held candidate local mapping in place of the file
- a callable that projects the held candidate public values onto the class's aliases

No process environment is a source there, so a process override and the handoff marker cannot supply a value the candidate omits.

Setting `COURSE_EXPLORER_SETTINGS_SOURCE=environment` makes `settings_customise_sources` return only the constructor and process sources, so an isolated child reads no file. `src/course_explorer_web/launch.py` uses that marker.

It loads the site's web settings, composes the seven required families the web server needs, and adds `EmbeddingRuntimeSettings()` only when `WEB_EMBEDDINGS_ENABLED` is true. It serializes each field that has a value through `configuration.environment_value`, retains only `HOME`, `PATH`, and `LANG` from the inherited environment, sets `PYTHONPATH` to the `src` directory that holds the loaded package, adds `MALLOC_ARENA_MAX` from the web setting, and execs `python -m course_explorer_web`. That supervisor starts one front router and its worker processes.

The seven families are the raw database, normalization, search, web, admission, feedback connection and feedback intake settings. A site with embedding features off therefore composes no embedding family. Its supervisor opens the artifact build for the catalogue, filter-options and plan-key artifacts and the study fragments alone. A site that serves them opens the hub pair, the shared stores and the packed search group count beside those artifacts.

The launcher hands over no `UsageSettings` value, because the retention key belongs to the usage report alone. It supplies one value for the shared `WEB_WORKERS` key that both settings families read, and one `WEB_APP_URL` value that the web and feedback intake families both read. The configured `INSTANCE_KEY` travels with the web family.

It forwards no `FEEDBACK_GITHUB_TOKEN`, `FEEDBACK_GITHUB_TIMEOUT_SECONDS`, administration key or worker key. A feedback request reads `config/feedback-form.json` through `load_feedback_definition` below, because the feedback definition is not a settings source, as [Configuration](/docs/backend/configuration.md#what-the-web-server-receives) states.

`SharedStorageSettings` declares the required `ADMIN_SHARED_ROOT` field. The `validate_shared_root` validator expands a leading `~/` against the home directory and refuses a blank or relative value. `load_shared_storage_settings()` reads it through the automatic composition.

The example workflow resolves the path, requires it outside the checkout and creates it with its parents and its `models` and `locks` directories when absent. A domain-mode run creates the `proxy` directory holding the machine-wide site proxy project there.

Its `models_root` and `locks_root` properties derive those two directories from the one configured root. `resolve_embedding_artifact` places a relative `EMBEDDING_ARTIFACT_PATH` inside the shared directory while an absolute path is used as written. The worker model paths keep their configured absolute or worker-checkout-relative meaning. The class is a member of `CONFIGURATION_SETTINGS_FAMILIES`, so the configuration editor saves the key through the family that owns it.

## Composition order

`src/course_explorer/configuration.py` is the sole file-source owner. It holds the ordered `PUBLIC_CONFIG_FILES` tuple and `_read_merged_public_configuration_cached`. That reader reads every registered file and merges them through `_merge_configuration_documents`, the one merge that rejects an alias defined in more than one file. The two serving files end the tuple, web before admission, so the loopback bind and the admission policy compose after the shared files.

The merged read and `_read_local_configuration_cached` are both cached by checkout root for the process lifetime. `clear_configuration_caches` drops both.

`_project_configuration` selects the requested aliases from merged values. `read_configuration_documents` returns each registered file as its own parsed document. It also parses supplied replacement text in place of one file's read, so a candidate file is validated against the same document set without writing it.

`parse_local_configuration` parses environment-file text into its assignments without interpolation. It refuses a malformed binding and a key assigned more than once under the runtime's case-insensitive names while keeping each mapping key's spelling.

`uv run python -m course_explorer.configuration shell` prints one `export` line per non-secret alias from the subsystem files, using a process override from `os.environ` when one is present. The exports include the worker and instance identities, because those are non-secret subsystem values. It does not read the environment file or export its credential aliases, which include the curriculum database password, the feedback application store password and the feedback sender token.

## The paired database resolver

`load_database_settings_with_identity(*, role="selected")` in `src/course_explorer/config/database.py` returns one database settings value together with the named role's dataset identity. A Selected bootstrap state root with neither pointer returns the configured connection and `None`. Otherwise it resolves the named role once through its pointer under the configured `ADMIN_STATE_ROOT`, replaces `POSTGRES_DB` with the receipt's database name, and returns the receipt's dataset id beside the settings. Working requires its receipt.

`load_database_settings(*, role="selected")` is the ordinary loader and returns the first item of that pair. Every feature read that only needs a connection keeps Selected. The serving supervisor calls the paired resolver once for Selected and stores the result in its settings bundle. A dataset route therefore reads one connection and one identity that cannot name different datasets. The stages, the worker session source and their reports call the resolver for Working. Resolution opens no database, and one call resolves the role's pointer once.

`load_feedback_settings()` reads `FeedbackSettings` through the same automatic composition. The class carries the feedback application store host, port, name, user and password and the attachment root, with no dataset-role field. Its `sqlalchemy_url` property builds one `URL` from those components. `src/course_explorer/db/session.py` accepts any settings value that exposes that property as a `DatabaseConnectionSettings`, so `create_database_engine` and `database_context` serve the curriculum database and the feedback application store through one resource lifetime.

`load_feedback_intake_settings()` reads `FeedbackIntakeSettings` through the same composition. The class inherits the one app address, so its exact site origin is `web_app_origin`. It inherits the destination repository and visibility from `FeedbackDestinationSettings` beside two positive hourly submission allowances and a positive request body bound.

The origin uses the inherited validation: HTTPS unless the hostname is `localhost`, `127.0.0.1` or `::1`, and no wildcard, whitespace, credentials, path, query, fragment or invalid TCP port. The repository validator requires one `owner/repository` name.

`load_feedback_sender_settings()` reads `FeedbackSenderSettings`, which composes `FeedbackDestinationSettings` with `FeedbackSenderCredentialsSettings`. The credential class carries the required nonblank `FEEDBACK_GITHUB_TOKEN` secret and the positive finite `FEEDBACK_GITHUB_TIMEOUT_SECONDS`, so a full sender load validates the destination and the credential together.

`FeedbackSettings`, `FeedbackIntakeSettings` and `FeedbackSenderCredentialsSettings` are registered in `CONFIGURATION_SETTINGS_FAMILIES`, so the configuration editor validates a feedback connection, destination, attachment-root, token or timeout save through the family that owns the edited alias. Destination saves and intake loads need no token, while a credential save validates the required secret, and a timeout save in the same family validates it too.

`load_feedback_definition(root)` in `src/course_explorer/feedback/definition.py` reads `config/feedback-form.json` and validates the ordered fields, the bilingual labels, the field and option identifiers, the upload limits and the issue mapping into closed models. The loader remembers one parsed definition per definition file path while the file's regular-file identity matches. It reads an edited file again. The models are frozen, so callers share one value.

`COURSE_EXPLORER_WEB_GENERATION` is a handoff inside the process, not a settings alias. The feature web entry point creates it before it starts its worker processes. `src/course_explorer_web/dataset.py` combines it with the selected dataset identity into the opaque identity the browser reads. It is not part of `config/web.toml`, the environment file, the launcher's alias allowlist or the configuration editor.

## Validation rules

Cross-field checks that a reader is most likely to meet:

| Class | Check |
|---|---|
| `KoriSettings` | The mapped first academic year must not exceed `CURRENT_ACADEMIC_YEAR`, and `KORI_REQUEST_INTERVAL_SECONDS` must be a positive finite number |
| `EmbeddingRuntimeSettings` | `EMBEDDING_CHUNK_OVERLAP_CHARACTERS` must be smaller than `EMBEDDING_CHUNK_MAX_CHARACTERS` |
| `TranslationSettings` | `TRANSLATION_MAX_TOKENS` must be smaller than `TRANSLATION_CONTEXT_SIZE`, and `TRANSLATION_ARTIFACT_PATH` basename must equal `TRANSLATION_ARTIFACT_FILE` when the source keys are present |
| `TranslationSettings` | `TRANSLATION_ARTIFACT_REPOSITORY`, `TRANSLATION_ARTIFACT_REVISION` and `TRANSLATION_ARTIFACT_FILE` are all present or all absent |
| `InferenceSettings` | Exactly two ordered local fit keys, unique alias and port, increasing context, and an MTP draft count only on the first key, and only when its speculation type names `draft-mtp` |
| `InferenceSettings` | `INFERENCE_MAX_TOKENS` plus `INFERENCE_FIT_HEADROOM_TOKENS` must be smaller than every local fit key context |
| `InferenceSettings` | The retry base and the retry poll interval must not exceed `INFERENCE_RETRY_MAX_BACKOFF_SECONDS` |
| `InferenceLocalVariantSettings` | Each entry's `artifact_path` basename must equal its `artifact_file`, and two keys that share an `artifact_path` must carry the same `artifact_sha256` |
| `InferenceRerankSettings` | `INFERENCE_RERANK_BATCH_SIZE` must not exceed `INFERENCE_RERANK_CONTEXT_SIZE`, and the artifact path basename must equal `INFERENCE_RERANK_ARTIFACT_FILE` |
| `AdministrativeDatasetSettings` | The dataset and worker database prefixes must be distinct |
| `WebAppSettings` | `WEB_APP_URL` must be one root HTTP or HTTPS address whose origin, without the optional root slash, matches its parsed scheme and netloc, with HTTPS unless the hostname is a loopback host |
| `SharedStorageSettings` | `ADMIN_SHARED_ROOT` must be nonblank and absolute, or begin with `~/` |
| `AdminWebSettings` | `ADMIN_WEB_ORIGIN` must be one exact HTTPS origin without credentials, path, query or fragment, and its spelling must equal its parsed scheme and netloc. `ADMIN_WEB_REPOSITORY_URL` must be one HTTPS GitHub owner and repository address. The inherited `WEB_APP_URL` follows the `WebAppSettings` rule |
| `SearchSettings` | `SEARCH_TIER_PRIORITY` must contain all four search methods once, each comparison threshold must be below its upper neighbor, and `CREDIT_FILTER_STEP` must be positive |
| `WebSettings` | The report region `WEB_NEXT_COURSE_REPORT_CACHE_BYTES`, the query-embedding region `WEB_QUERY_EMBEDDING_CACHE_BYTES` and the four request-input bounds must be positive |
| `AdmissionSettings` | `ADMISSION_ENABLED` requires `WEB_WORKERS` of at least 2, `ADMISSION_SCORE_HEADROOM` must be at most `ADMISSION_SCORE_RELEASE`, which must be below `ADMISSION_SCORE_SATURATION`, and each cost curve's knee basis must be above its origin basis |

Field-level checks also:

- bound ports to 1 to 65535
- require loopback hosts
- require absolute worker paths and repository-relative state roots
- accept absolute or checkout-relative inference and rerank artifact paths
- require lowercase 40-character revisions and 64-character SHA-256 identities

## The configuration editor

`src/course_explorer_admin/configuration.py` owns the operator's one-key editor and the one-candidate multi-key save. Its three reports carry the file listing, one file's values and one saved key. A save builds the settings families whose validation aliases contain the edited key, comparing the key and the aliases without case, inside one candidate configuration block.

`apply_configuration_values` publishes an interdependent set of subsystem-file keys in one validated candidate. `validate_configuration_values` validates the same candidate without writing it, so a caller can check several fragments before the first write. The block's sources read the held snapshot, so a family load opens no configuration file.

The families in `CONFIGURATION_SETTINGS_FAMILIES` of `src/course_explorer/config/__init__.py` are the base inventory. A caller adds the families of a package the base product does not import as its own tuple. `AdminWebSettings` owns the registered `config/admin_web.toml`, so an edit of any of its keys validates through that family.

`FeedbackSettings` owns the feedback connection and attachment-root keys of the registered `config/feedback.toml`. `FeedbackIntakeSettings` owns its destination and intake keys and inherits the `WEB_APP_URL` key of `config/web.toml`, so those keys are editable in the same way. The feedback definition is not a TOML file, so the editor neither lists nor writes it.

`SharedStorageSettings` owns `ADMIN_SHARED_ROOT` of `config/database.toml`. `InstanceSettings` owns `INSTANCE_KEY` and the optional `INSTANCE_DISPLAY_LABEL`, and exposes the read-only `display_label` property.

`WebSettings` inherits the app address from `WebAppSettings` and the instance key and display label property from `InstanceSettings`, so those keys and the three web feature-switch keys are editable in `config/web.toml`. `UsageSettings` owns the web file's usage-retention key.

An edit of `WEB_APP_URL` validates through `WebSettings`, `AdminWebSettings` and `FeedbackIntakeSettings`, the three families that inherit it. An edit of `INSTANCE_KEY` validates through `InstanceSettings`, `WebSettings`, `AdminWebSettings`, `KoriSettings` and `NormalizationSettings`, which all inherit the key. An edit of `INSTANCE_DISPLAY_LABEL` validates through the same five families.

`AdmissionSettings` owns the admission keys of `config/admission.toml`, and an edit of the shared `WEB_WORKERS` key validates both `WebSettings` and `AdmissionSettings`. `AdminWebSettings` owns the 10 administration keys of the registered `config/admin_web.toml`, so those keys are editable in the same way.

A subsystem-file save reads the environment file freshly through `configuration.read_candidate_local_configuration`, which decodes the file without newline translation and parses it through `parse_local_configuration` on every call. A malformed binding and a key assigned more than once in that file, ignoring case, both refuse the save, so the candidate never uses the values a runtime cache holds.

An environment-file save locates the stored binding without case and preserves the spelling, whitespace, comments and line endings the file holds. The runtime reader `configuration.read_local_configuration` holds its cached `dotenv_values` mapping for the process lifetime.

An environment-file save also accepts a credential key that a settings family owns while the file does not carry it. The writer appends one quoted assignment in the first line-ending style the file holds, leaves every other byte as it is, and validates the whole candidate through the owning family.

A key that a family owns without being a credential, and a key that no family owns, are refused when the file does not carry them. A value that is not a JSON string is refused before either environment-file branch renders it.

The save renders only the edited key's text and leaves every other key with its comments, its order and its line endings. A subsystem-file candidate is published atomically: one same-directory temporary file is written, synced and renamed over the target, and the target holds its own permission bits.

An environment file whose device differs from its directory's device is a single-file bind mount that neither a rename nor a replacement can publish. The writer therefore rewrites it through its own inode, opened and truncated to the payload's length. A same-device environment file takes the atomic write, and the environment file is published as mode 0600 either way.

A subsystem-file candidate omits every local name whose lowercase spelling matches the edited alias, so an environment-file value of any case cannot mask that candidate. An environment-file edit validates its freshly rendered assignments instead. Other local values hold their precedence, so a key that needs a credential validates.

A key of a registered file that no listed family declares fails instead of claiming a validation. A key of the environment file that no family declares carries its string and file grammar alone when the file already carries it.

`configuration.configuration_candidate` holds the merged public values and local values in a `ContextVar`. The merge inside it rejects a candidate that repeats an alias. The snapshot holds the merged public values and the local values. The block resets its token in the `finally` branch.

## The Compose environment file

`src/course_explorer_admin/compose.py` owns the one generated environment file for Docker Compose. [Configuration](/docs/backend/configuration.md#the-compose-environment-file) states its behavior and the safety rules of the bridge. `compose_environment()` calls `load_raw_database_settings()`, `load_embedding_runtime_settings()`, `load_instance_settings()`, `load_shared_storage_settings()` and `load_feedback_settings()`. It returns their mapping onto the interpolation aliases in the runtime and example Compose files, including `COURSE_EXPLORER_PROJECT_NAME`.

The file also carries three identity aliases and five host-path aliases.

- `COURSE_EXPLORER_UID` and `COURSE_EXPLORER_GID` are the invoking process's ids.
- `COURSE_EXPLORER_DOCKER_GID` is the Docker socket's group.
- `COURSE_EXPLORER_HOST_ROOT` is the Docker host's absolute checkout path.
- `COURSE_EXPLORER_HOST_HOME` is the Docker host's home directory.
- `COURSE_EXPLORER_GIT_COMMON_DIR` is the Docker host's absolute Git common directory.
- `COURSE_EXPLORER_SSH_DIR` is the Docker host's absolute SSH directory.
- `ADMIN_SHARED_ROOT` is the configured shared directory, whose home prefix expands against `COURSE_EXPLORER_HOST_HOME`, so the value names the host's directory in every process.

The file also carries the repository-relative `ADMIN_STATE_ROOT`, which the site container mounts read-only, and `FEEDBACK_POSTGRES_PASSWORD`, the feedback application store's password, which the site container reads. The `web`, `admin`, `sender` and `worker` services take their `user` values from the identity aliases. The `admin` and `worker` services add the Docker socket's group.

The `admin` service receives all five host-path aliases and mounts the checkout, the Git common directory, the shared root and the SSH directory. The `worker` service mounts the host root, the Git common directory, the host home's runtime tree and the shared root, and no SSH directory.

`_write_bridge` writes `compose.env` with `os.open(..., 0o600)` inside a `tempfile.mkdtemp` directory changed to mode 0700, and `main` passes it as `--env-file` to `docker compose`. `_quote_bridge_value` renders each value in single quotes, rejects a value carrying a line break, and escapes an inner quote.

A caller-supplied `COMPOSE_PROJECT_NAME` is forwarded as `--project-name` rather than written into the file. `main` names the Docker host's checkout as the project directory and its `docker-compose.yml` as the file.

`compose.docker_prefix` decides the Docker privilege. It runs `docker` directly when the account can write `/var/run/docker.sock`, and otherwise runs the command through `sudo`, with `-n` for a non-interactive caller.

`compose.host_checkout_root` reads `COURSE_EXPLORER_HOST_ROOT` when the process carries it and derives the path from `administration.repository_root()` otherwise. `compose.host_home` reads `COURSE_EXPLORER_HOST_HOME` and falls back to the account's home directory. `compose.host_git_common_dir` reads `COURSE_EXPLORER_GIT_COMMON_DIR` and falls back to `git rev-parse --path-format=absolute --git-common-dir` run in the host checkout root. `compose.host_ssh_directory` reads `COURSE_EXPLORER_SSH_DIR` and falls back to the account's `.ssh` directory. The `finally` block removes the directory after the subprocess returns.

## Adding a setting

1. Add a field with a `validation_alias` to the settings class that owns the family, or to another class in `src/course_explorer/config/` with a `load_*` function beside it.
2. Add the key and its value to the matching file under `examples/config/`.
3. Add the class to `CONFIGURATION_SETTINGS_FAMILIES` in `src/course_explorer/config/__init__.py` when a registered subsystem file carries its keys, so the configuration editor can save them.
4. Add or extend a test under `tests/config/`.

When that class must be reachable from the administration side, extend the owning caller rather than adding a second source path, and put credentials in the environment file rather than the subsystem files or their templates.

## Tests

`tests/config/` holds the settings tests.

- `test_configuration_sources.py` covers automatic composition, override precedence, the example usage retention and its process override, the administration family's example values and its process override, the candidate sources and the handoff marker, duplicate-alias rejection, the Compose environment file and its cleanup, and the `configuration shell` export.
- `test_settings.py` covers loopback rejection across the local families, the administration family included.
- `test_inference_settings.py` covers the two-key inference identity and the rerank identity.
- `tests/admin/test_configuration.py` covers the editor's reads, one-key saves and refused candidates.

`tests/config/_support.py` projects the committed example tree into the fixture maps, and `write_example_config_tree` in `tests/support/__init__.py` materializes it under a temporary root.
