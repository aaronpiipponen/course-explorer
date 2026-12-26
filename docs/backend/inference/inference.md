# Inference

Inference reads the effective text of a target course and proposes inferred prerequisites and equivalence groups, stored apart from the official catalogue.

## What inference produces

Inference proposes [inferred prerequisites](/docs/reference/glossary.md#prerequisites-and-routes) from the teaching text of one [target course](/docs/reference/glossary.md#inference) and records courses the text treats as interchangeable as equivalence groups. Every inferred prerequisite is required or recommended, and an equivalence group holds two or more courses.

Inferred output sits in its own tables beside the official catalogue. Writing it never modifies an official prerequisite, substitution, course or module. The interface identifies inferred relationships separately, and the graph includes them only when the **Inferred** toggle is on. [Data model](/docs/backend/catalogue/data-model.md) describes the stores.

A successful target course receives one whole result. It holds its direct prerequisites as required and recommended options, its equivalence groups and its [finding flags](/docs/reference/glossary.md#inference). Each option and group carries its own flag list, which may be empty.

## The target course and its teaching text

One run judges a target course from its own teaching text and a bounded candidate list. Its request carries a packet of the target and its ordered candidates. Each carries its identity, course code, activity state, effective teaching text and the selected prompt cells the field selection retains. [Inference pipeline](/docs/backend/inference/inference-pipeline.md) lists the packet fields.

The packet separates teaching cells from prompt cells.

- The teaching cells are the effective cells of the configured inference language and origin pairs, and they drive candidate retrieval and the rerank.
- The prompt cells are the selected teaching cells plus selected official non-teaching cells in the allowed official languages.

The full effective catalogue drives embedding readiness. No official prerequisite option or official substitution option reaches the model. [Inference pipeline](/docs/backend/inference/inference-pipeline.md) describes the cell sets, language selection and prompt fields.

The diagram shows each cell set inside the label-safe boundary, with the text that supplies it and the consumer that reads it. The dashed arrow marks the policy that selects the cells, and official prerequisite structure reaches only the proposal.

![Effective text supplies embedding readiness, the packet's teaching cells and the prompt cells, which also take selected official non-teaching cells. The inference policy selects the cells inside the label-safe boundary. Teaching cells feed retrieval and the rerank, prompt cells feed the prompt, and official prerequisite structure reaches only the proposal.](/docs/diagrams/inference-text-policies.svg)

The whole packet is sent or the target fails. A packet that fits no configured local key is one capacity failure for that target, with reason `context_exceeded`. The run then continues with the other targets. [Inference scheduling and disposition](/docs/backend/inference/inference-scheduling.md) states the fit rule.

The diagram follows one target course from effective text through candidate selection, generation and validation to the stored inferred set. The accent outline marks the label-safe model inputs, which exclude official prerequisite structure from candidate selection and every model input. Official prerequisite structure enters only at the proposal, which deduplicates the accepted result.

![Effective text feeds a candidate pool, a rerank and a packet, a local language model generates a result, validation accepts it, a proposal deduplicates it against official prerequisites, and publication writes inferred sets and equivalence groups. The accent outline marks the label-safe model inputs, which exclude official prerequisite structure from candidate selection and every model input.](/docs/diagrams/inference-pipeline.svg)

## Label safety

[Label safety](/docs/reference/glossary.md#inference) separates the evidence used to propose a prerequisite from the official answer. Candidate selection ranks courses from embedded teaching text. Every model input holds effective teaching cells, prompt cells and identities. The prompt and model input come from that evidence.

> [!IMPORTANT]
> Official prerequisite structure is excluded from candidate selection and every model input. The composer reads the official prerequisite and substitution options only after a result exists, so the model that proposes a prerequisite never sees the official answer.

## Candidate retrieval and rerank

Candidate courses come from the [embedded teaching text](/docs/backend/text-and-vectors/embeddings.md) of the catalogue. A target is compared with every represented course, and the closest form a pool of `INFERENCE_SELECTION_POOL_K` courses. The pool combines one comparison over every field with one per configured field, in one deterministic order.

The rerank scores each target and candidate pair with a cross-encoder and keeps the strongest `INFERENCE_SELECTION_FINAL_K` candidates for the language model.

| Key | Meaning | Example |
|---|---|---|
| `INFERENCE_SELECTION_POOL_K` | Closest courses the pool keeps before the rerank | 1000 |
| `INFERENCE_SELECTION_FINAL_K` | Candidates the rerank keeps for the language model | 50 |
| `INFERENCE_MULTIVIEW_EVALUATION_FIELDS` | Teaching-text fields the pool compares in a separate view | name, content, outcomes |
| `INFERENCE_MULTIVIEW_FUSION_RANK_OFFSET` | Rank offset fusing the field views into one pool order | 60 |
| `INFERENCE_TARGET_FIELDS` | Official fields the prompt carries for the target, overriding the university map default | name, content, outcomes, prerequisite_text |
| `INFERENCE_POOL_FIELDS` | Official fields the prompt carries for every candidate, overriding the university map default | name, content, outcomes |
| `INFERENCE_RERANK_QUERY_MAX_CHARACTERS` | Character bound of the target text one rerank request sends | 1536 |
| `INFERENCE_RERANK_DOCUMENT_MAX_CHARACTERS` | Character bound of one candidate text a rerank request sends | 1536 |

Every key is in `config/inference.toml`. The pool holds active and inactive courses, because an inactive course is a valid prerequisite source.

The two prompt field keys are optional. Without them the configured university map entry supplies its defaults: target name, content, outcomes and prerequisite text, and pool name, content and outcomes. Valid values are `name`, `content`, `outcomes`, `prerequisite_text` and `additional_info`, in that order.

Each rerank request sends one target text and one candidate text, rendered from the course code and effective teaching cells only. The scored order selects the packet's candidates in one deterministic order.

[Candidate retrieval, multiview fusion and reranking](/docs/experiments/inference/candidate-retrieval-and-reranking.md#which-selection-the-product-uses) gives the measurements that set the pool depth and the text bounds, and [Candidate packet selection](/docs/experiments/inference/candidate-packet-selection.md) gives the comparison that selected the cross-encoder-only packet at a fixed size of 50.

## Generation and validation

Each attempt asks the local model for one complete result for its target: a required option set, a recommended option set, equivalence groups and target-level routing metadata. Each option names its member course codes, evidence, confidence and zero or more finding flags. The configured finding policy retains every flag. [Inference scheduling and disposition](/docs/backend/inference/inference-scheduling.md#failures-retries-and-isolation) describes retries.

Model output is untrusted. A result is accepted only when it parses as strict JSON and validates against the contract, schema `v2`.

The contract refuses these answers:

- a contradictory answer
- a logically identical option or group repeated
- a course both required and recommended
- a suppressed candidate that is also a direct option
- the target as its own direct or suppressed source
- a code naming no curriculum course or two canonical courses
- a confidence outside 0 to 1

An equivalence group may contain the target.

An accepted result states one complete answer, so a partial or contradictory answer is refused, not repaired. [Inference pipeline](/docs/backend/inference/inference-pipeline.md) lists the contract rules, flag vocabulary and emitted schema.

The finding-flag measurements are in [Prompt and flag schema tuning](/docs/experiments/inference/prompt-and-flag-schema-tuning.md), and prompt selection in [Prompt sweeps and the v9 selection](/docs/experiments/inference/prompt-sweeps-and-v9-selection.md).

### Direct prerequisites and suppression

The model classifies each candidate and records every non-direct candidate with its raw outcome. A candidate with outcome `too_basic_transitive` is a broad or transitive foundation below the target's entry level and is not a direct prerequisite.

A suppressed non-direct candidate cannot also be a direct option, and the direct prerequisite outcome is refused for it. Suppression evidence is stored with the result, so a broad foundation is reported, not dropped.

## Proposals and publication

An accepted result becomes a proposal composed from that result. Composition makes the only deduction against official data, in three cases:

- an inferred option that holds every course of an official option of the same category is dropped whole. An official course A therefore leaves nothing of an inferred "A and C"
- an inferred option that holds every course of an official option of the other category loses those courses and keeps the rest
- an equivalence group repeating the target plus one official single-course substitute is dropped

Other options and groups keep their finding flags. `INFERENCE_RECOMMENDATION_POLICY` (`include`) and `INFERENCE_FINDING_FILTER_POLICY` (`none`) select the retained-recommendation and no-cutoff policies, so no threshold, drop or demotion narrows the output. [Inference pipeline](/docs/backend/inference/inference-pipeline.md) states the exact rule.

[Confidence and flag calibration](/docs/experiments/inference/confidence-and-flag-calibration.md) records the confidence bins, the target-level routing check and the filter's fit and validation. [Reference answers and judging](/docs/experiments/inference/reference-answers-and-judging.md) states the corrected-reference method.

Publication writes accepted proposals into the inferred sets and equivalence groups of the catalogue. An accepted result becomes the whole stored result of its target, and each set and group is written in one step. Publication reads only the courses an accepted result names and reruns no selection, rerank or model work.

[Inference coverage](/docs/reference/glossary.md#inference) reports inferred sets with counts of eligible, retained complete, published and uncovered targets.

- A target with no accepted result and no operator decision has no inferred set, counts as uncovered and contributes no inferred prerequisite.
- An operator **done** decision completes a target with no inferred output even without an accepted result. It counts as complete coverage, and publication removes its inference-produced set and equivalence groups.
- A target whose accepted result names no option has a complete set with no option and contributes no inferred prerequisite.

[Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md) shows how the graph draws official and inferred requirements, and [Inference scheduling and disposition](/docs/backend/inference/inference-scheduling.md) states both decisions and outcomes.

## The local model and rerank runtimes

Inference is a remote stage, and both language models run on the worker as local models served over a loopback address.

Each artifact is pinned by a revision and a SHA-256 digest. `INFERENCE_RUNTIME_REVISION` in `config/inference.toml` pins the serving runtime, and each `INFERENCE_LOCAL_VARIANTS` entry pins its source-model and artifact revisions, artifact digest and artifact path. The cross-encoder uses `INFERENCE_RERANK_MODEL_REVISION`, `INFERENCE_RERANK_ARTIFACT_REVISION` and `INFERENCE_RERANK_ARTIFACT_SHA256` with the same runtime revision.

`INFERENCE_HOST` and `INFERENCE_RERANK_HOST` accept only a loopback address, so the worker serves the models to itself. `INFERENCE_LOCAL_VARIANTS` names two keys ordered by increasing context. Each names its source model and artifact, so two keys serve one file or two files. A loaded key counts a request's tokens, and the run loads the first key when none is loaded. [Inference scheduling and disposition](/docs/backend/inference/inference-scheduling.md#the-fit-rule) lists the keys and context sizes, and [Local model hardware and throughput](/docs/experiments/inference/local-model-hardware-and-throughput.md) gives their measured fit and throughput.

Work produced under a different model, runtime, prompt version, schema version, pipeline version, route, target identity, activity context or rendered input has a distinct identity, and each stored result records the identity that produced it. [Inference pipeline](/docs/backend/inference/inference-pipeline.md#identities-and-hashes) lists the identity components.

### The generation model and artifact keys

Each ordered `INFERENCE_LOCAL_VARIANTS` entry carries its own fit values, source model and artifact identity. The table's first nine keys belong to each entry, and the remaining keys belong to the file. Every key is required in `config/inference.toml`.

The source model and artifact carry their own repository and revision. The digest is checked against the downloaded bytes, and the artifact path names exactly its file.

| Key | Meaning | Example |
|---|---|---|
| `alias` | Short request alias the runtime answers | `qwen3.8-27b-iq3-mix-128k-mtp` |
| `model_repository` | Source model repository (`owner/repository`) | `Qwen/Qwen3.8-27B-FP8` |
| `model_revision` | Pinned commit of the source model | a 40-character commit |
| `artifact_repository` | Quantized artifact repository (`owner/repository`) | `vmarcelo/Qwen3.8-27B-MIX_GGUF` |
| `artifact_revision` | Pinned commit of the artifact | a 40-character commit |
| `artifact_file` | GGUF file name without a directory | `Qwen3.8-27B-IQ3-MIX.gguf` |
| `artifact_path` | Artifact path, absolute or relative to the worker checkout, whose basename equals the file name | `models/qwen3.8-27b-iq3-mix-f922f9d9/Qwen3.8-27B-IQ3-MIX.gguf` |
| `artifact_quant` | Quantization token in the model identity, alphanumeric groups joined by `_` or `-` | `IQ3_MIX` |
| `artifact_sha256` | SHA-256 digest the downloaded bytes must match | a 64-character digest |
| `INFERENCE_PARALLEL` | Parallel sequence slots the runtime serves, a positive integer | 1 |
| `INFERENCE_GPU_LAYERS` | Model layers offloaded to the GPU, `all` or a nonnegative integer | `all` |
| `INFERENCE_FLASH_ATTENTION` | Flash-attention mode, whose only valid value is `on` | `on` |
| `INFERENCE_REQUEST_TIMEOUT_SECONDS` | Bound of one generation request in seconds, above zero and at most 600 | 600 |
| `INFERENCE_TEMPERATURE` | First-attempt temperature of one calculation, whose only valid value is zero | 0.0 |
| `INFERENCE_RETRY_TEMPERATURE` | Temperature of every attempt after the first, above zero and at most 2 | 0.3 |
| `INFERENCE_SEED` | Base seed, a nonnegative integer advanced by the durable lifetime attempt ordinal | 0 |
| `INFERENCE_CHAT_TEMPLATE_KWARGS` | Chat-template flags, required to be exactly `{ enable_thinking = false }` | `{ enable_thinking = false }` |
| `INFERENCE_PROMPT_VERSION` | Prompt version, which pairs with schema version `v2` | `v9` |
| `INFERENCE_SCHEMA_VERSION` | Result schema version, one literal | `v2` |
| `INFERENCE_PIPELINE_VERSION` | Pipeline version, one literal | `v1` |
| `INFERENCE_PROPOSAL_VERSION` | Proposal composition version, one literal | `v1` |
| `INFERENCE_ROUTING_POLICY` | Routing policy, one literal | `solo_fit_only` |
| `INFERENCE_RECOMMENDATION_POLICY` | Retained-recommendation policy, one literal | `include` |
| `INFERENCE_FINDING_FILTER_POLICY` | Finding filter policy, one literal | `none` |
| `INFERENCE_CONTROLLER_HEALTH_ATTEMPTS` | Runtime health reads one start makes, one configured interval apart, from 1 to 600 | 120 |

The worker install offers three tracked model presets under `examples/config/presets/`, and writes a chosen preset into the worker's `config/inference.toml` and `config/translation.toml`. [Model presets](/docs/getting-started/model-presets.md) tables each preset's files and contexts.

The 16 GB preset's first key is the Qwen3.8-27B IQ3-MIX model with MTP speculation. Its fallback is the 12 GB preset's main Qwen3.8-27B file. Every other key runs without MTP speculation, because the runtime takes no separate draft model.

A preset passes when its files fit the named card and return the stage's result format. The presets measure no model quality.

Each `INFERENCE_LOCAL_VARIANTS` entry states its alias, port, context size, KV cache type, batch and micro-batch sizes, speculation type, MTP draft count, achieved maximum context and model and artifact identity.

[Inference scheduling and disposition](/docs/backend/inference/inference-scheduling.md#the-fit-rule) states the fit rule with output cap `INFERENCE_MAX_TOKENS` and margin `INFERENCE_FIT_HEADROOM_TOKENS`. [Failures, retries, and isolation](/docs/backend/inference/inference-scheduling.md#failures-retries-and-isolation) states attempt bound `INFERENCE_MAX_ATTEMPTS` and retry waits `INFERENCE_RETRY_BACKOFF_SECONDS`, `INFERENCE_RETRY_MAX_BACKOFF_SECONDS` and `INFERENCE_RETRY_POLL_SECONDS`.

### The rerank artifact and serving keys

The cross-encoder is a separate pinned artifact served by the same runtime revision at its own loopback address and port.

| Key | Meaning | Example |
|---|---|---|
| `INFERENCE_RERANK_PORT` | Loopback port the cross-encoder serves | 18083 |
| `INFERENCE_RERANK_MODEL_ALIAS` | Short ASCII alias a rerank request names | `bge-reranker-v2-m3-q8` |
| `INFERENCE_RERANK_MODEL_REPOSITORY` | Cross-encoder source repository (`owner/repository`) | `BAAI/bge-reranker-v2-m3` |
| `INFERENCE_RERANK_MODEL_REVISION` | Pinned commit of the source model | a 40-character commit |
| `INFERENCE_RERANK_ARTIFACT_REPOSITORY` | Quantized cross-encoder repository | `gpustack/bge-reranker-v2-m3-GGUF` |
| `INFERENCE_RERANK_ARTIFACT_REVISION` | Pinned commit of the artifact | a 40-character commit |
| `INFERENCE_RERANK_ARTIFACT_FILE` | GGUF file name without a directory | `bge-reranker-v2-m3-Q8_0.gguf` |
| `INFERENCE_RERANK_ARTIFACT_PATH` | Artifact path, absolute or relative to the worker checkout, whose basename equals the file name | `models/bge-reranker-v2-m3-3093af03/bge-reranker-v2-m3-Q8_0.gguf` |
| `INFERENCE_RERANK_ARTIFACT_QUANT` | Quantization, one literal | `Q8_0` |
| `INFERENCE_RERANK_ARTIFACT_SHA256` | SHA-256 digest the downloaded bytes must match | a 64-character digest |
| `INFERENCE_RERANK_CONTEXT_SIZE` | Serving context in tokens, from 1 to 8192 | 8192 |
| `INFERENCE_RERANK_BATCH_SIZE` | Physical batch and micro-batch, from 1 to 8192 and no greater than the context | 2048 |
| `INFERENCE_RERANK_REQUEST_TIMEOUT_SECONDS` | Bound of one cross-encoder request in seconds, above zero and at most 60 | 60 |
| `INFERENCE_RERANK_TEXT_LAYOUT` | Order of the teaching-text fields in one pair, one literal | `content-first` |

`INFERENCE_RERANK_REQUEST_TIMEOUT_SECONDS` belongs to the rerank runtime identity, so a changed value selects a different rerank input identity.

The module layout, identities and stored tables behind this behavior are in [Inference pipeline](/docs/backend/inference/inference-pipeline.md).
