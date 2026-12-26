"""Exercise the server enforcement of the three per-site feature switches, the serving dataset
identity and the shared serving objects the routes read.
"""

from __future__ import annotations

import json
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel

from course_explorer.administration import administrative_json, atomic_write_private_text
from course_explorer.comparison import commands as comparison_commands
from course_explorer.curriculum import CourseSummary, RepresentedCourseSummary
from course_explorer.datasets import DatasetPointer, DatasetReceipt
from course_explorer.example_data import EXAMPLE_SOURCE_ATTRIBUTION
from course_explorer.hashing import json_sha256
from course_explorer.instance import UNIVERSITIES
from course_explorer.next_courses import commands as next_courses_commands
from course_explorer.prerequisite import commands as prerequisite_commands
from course_explorer.prerequisite.graph import PrerequisiteCompileLimitError
from course_explorer.recommendations import commands as recommendation_commands
from course_explorer.recommendations import module_commands as recommended_module_commands
from course_explorer.search import commands as search_commands
from course_explorer.search import lookup_commands, module_commands, prerequisite_coverage
from course_explorer.search.projection import LookupProjection
from course_explorer.study_structure import commands as study_structure_commands
from course_explorer_web import serving_cache
from course_explorer_web.app import app
from course_explorer_web.dataset import SERVING_GENERATION_ENV, resolve_serving_dataset
from course_explorer_web.routes.comparison import ComparisonRequest
from course_explorer_web.routes.module_search import ModuleSearchRequest
from course_explorer_web.routes.next_courses import NextCoursesRequest
from course_explorer_web.routes.prerequisite_inputs import PrerequisiteGraphRequest
from course_explorer_web.routes.prerequisites_covered import PrerequisitesCoveredRequest
from course_explorer_web.routes.recommendations import RecommendationsRequest
from course_explorer_web.routes.recommended_modules import RecommendedModulesRequest
from course_explorer_web.routes.search import SearchRequest
from course_explorer_web.serving import MEASURE_GRAPH_HEADER
from course_explorer_web.serving_cache import (
    preloaded_lookup_projection,
    preloaded_serving_settings,
    serving_caches,
)
from tests.datasets._support import sample_receipt
from tests.web.conftest import refresh_serving_settings

_DRAWING_LIMIT = 137
_COMPILED_PIECES_LIMIT = 151
_COMPACT_NODE_LIMIT = 4242
_EMPTY_FILTER_OPTIONS = {
    "academic_year_start": 2026,
    "course_academic_years": [],
    "module_academic_years": [],
    "course_credits_min": None,
    "course_credits_max": None,
    "module_credits_min": None,
    "module_credits_max": None,
    "credit_filter_step": "0.5",
    "module_types": [],
}


def _assert_shared_read(endpoint: str, serving, kwargs: dict[str, object]) -> None:
    """Prove a representative route reads the shared serving objects.

    Every route except module search, recommendations and recommended modules receives the shared
    session factory. The search, comparison, prerequisites, next-courses, prerequisites-covered,
    recommendations, recommended-modules and course-summaries routes receive the preloaded lookup
    projection. The next-courses and coverage routes receive the shared next-course report cache,
    the coverage route receives the coverage owner, and the study-structure route receives the
    shared fragment store and the configured academic year start.
    """
    bundle = preloaded_serving_settings()
    cache = serving_caches(serving)
    if endpoint not in (
        "/api/module-search",
        "/api/recommendations",
        "/api/recommended-modules",
    ):
        assert kwargs["session_factory"] is cache.database.factory()
    if endpoint in (
        "/api/search",
        "/api/comparison",
        "/api/prerequisites",
        "/api/next-courses",
        "/api/prerequisites-covered",
        "/api/recommendations",
        "/api/recommended-modules",
        "/api/course-summaries",
    ):
        assert kwargs["projection"] is preloaded_lookup_projection()
    if endpoint in ("/api/search", "/api/comparison"):
        assert kwargs["embedding_settings"] is bundle.embedding
        assert kwargs["embedding_configuration_hash"] == bundle.embedding_configuration_hash
    if endpoint == "/api/search":
        assert kwargs["query_embedding_cache"] is cache.query_embeddings
        assert kwargs["embedding_client"] is bundle.search_embedding_client
        if bundle.web.embeddings_enabled:
            reads = cache.artifacts.embedding_reads()
            assert kwargs["hub"] == reads.hubs[0]
            assert kwargs["search_group_count"] == reads.search.group_count
            assert kwargs["search_active_group_scope"] == reads.search.active_group_scope
        else:
            assert kwargs["hub"] is None
            assert kwargs["search_group_count"] is None
            assert kwargs["search_active_group_scope"] is None
    if endpoint in ("/api/comparison", "/api/recommendations"):
        reads = cache.artifacts.embedding_reads()
        assert kwargs["hub"] == reads.hubs[0]
        assert kwargs["outcomes_hub"] == reads.hubs[1]
    if endpoint == "/api/recommendations":
        reads = cache.artifacts.embedding_reads()
        assert kwargs["shared_store"] is reads.shared_store
        for removed in (
            "database_settings",
            "session_factory",
            "embedding_settings",
            "embedding_configuration_hash",
        ):
            assert removed not in kwargs
    if endpoint == "/api/recommended-modules":
        reads = cache.artifacts.embedding_reads()
        assert kwargs["shared_store"] is reads.shared_store
        assert kwargs["inactive_only_versions"] is cache.module_reads.inactive_only_versions
        assert kwargs["build_year_rows"] is cache.module_reads.build_year_rows
        for removed in ("database_settings", "session_factory"):
            assert removed not in kwargs
    if endpoint in ("/api/next-courses", "/api/prerequisites-covered"):
        assert kwargs["report_cache"] is cache.next_course_reports
    if endpoint == "/api/prerequisites-covered":
        assert kwargs["coverage"] is cache.prerequisite_coverage
    if endpoint == "/api/study-structure":
        assert kwargs["fragment_store"] is cache.artifacts.study_fragments
        assert kwargs["academic_year_start"] == bundle.academic_year_start


class _SentinelReport(BaseModel):
    """The one small serializable report a spied command boundary returns."""

    payload: str

    @property
    def solver(self) -> SimpleNamespace:
        """Return the solver root the graph route compares its target against."""
        return SimpleNamespace(root_group_id="sentinel-target", courses=())


class _RootedReport(BaseModel):
    """One serializable graph report whose solver names one root course and its official code."""

    payload: str

    @property
    def solver(self) -> SimpleNamespace:
        """Return a solver whose root `group-root` carries the official code `COMP.CS.100`."""
        return SimpleNamespace(
            root_group_id="group-root",
            courses=(SimpleNamespace(group_id="group-root", code="COMP.CS.100"),),
        )


class _FeatureReadCase:
    """One embeddings-off read, its minimal closed request and its owning command boundary."""

    __slots__ = ("body", "command", "endpoint", "owner")

    def __init__(self, endpoint: str, body: dict[str, object], owner: object, command: str) -> None:
        self.endpoint = endpoint
        self.body = body
        self.owner = owner
        self.command = command


class _PolicyCase:
    """One cached read, its closed request model, its command boundary and the policy it applies."""

    __slots__ = (
        "body",
        "command",
        "drawing_limit",
        "endpoint",
        "model",
        "owner",
        "policy_field",
        "requested_field",
        "site_switch",
    )

    def __init__(
        self,
        endpoint: str,
        body: dict[str, object],
        model: type[BaseModel],
        owner: object,
        command: str,
        *,
        site_switch: str,
        policy_field: str,
        requested_field: str | None,
        drawing_limit: bool = False,
    ) -> None:
        self.endpoint = endpoint
        self.body = body
        self.model = model
        self.owner = owner
        self.command = command
        self.drawing_limit = drawing_limit
        self.site_switch = site_switch
        self.policy_field = policy_field
        self.requested_field = requested_field


class _CachedRead:
    """One cached HTTP read, its command spy call shape and its published metadata."""

    __slots__ = (
        "body",
        "command",
        "endpoint",
        "model",
        "owner",
        "positional",
        "with_compact_nodes",
    )

    def __init__(
        self,
        endpoint: str,
        body: dict[str, object],
        model: type[BaseModel],
        owner: object,
        command: str,
        *,
        positional: tuple[object, ...] = (),
        with_compact_nodes: bool = False,
    ) -> None:
        self.endpoint = endpoint
        self.body = body
        self.model = model
        self.owner = owner
        self.command = command
        self.positional = positional
        self.with_compact_nodes = with_compact_nodes


_FEATURE_READ_CASES = (
    _FeatureReadCase(
        "/api/comparison",
        {"course_a": "COMP.CS.100", "course_b": "COMP.CS.200"},
        comparison_commands,
        "run_course_comparison_command",
    ),
    _FeatureReadCase(
        "/api/recommendations",
        {"display_language": "fi"},
        recommendation_commands,
        "run_recommendations_command",
    ),
    _FeatureReadCase(
        "/api/recommended-modules",
        {"display_language": "fi"},
        recommended_module_commands,
        "run_recommended_modules_command",
    ),
)

_INFERENCE_CASES = (
    _PolicyCase(
        "/api/prerequisites",
        {"target_code": "COMP.CS.100"},
        PrerequisiteGraphRequest,
        prerequisite_commands,
        "run_prerequisite_command",
        site_switch="WEB_INFERENCE_ENABLED",
        policy_field="include_inferred",
        requested_field="include_inferred",
        drawing_limit=True,
    ),
    _PolicyCase(
        "/api/next-courses",
        {"display_language": "fi"},
        NextCoursesRequest,
        next_courses_commands,
        "run_next_courses_command",
        site_switch="WEB_INFERENCE_ENABLED",
        policy_field="include_inferred",
        requested_field="include_inferred",
    ),
    _PolicyCase(
        "/api/prerequisites-covered",
        {},
        PrerequisitesCoveredRequest,
        prerequisite_coverage,
        "run_prerequisites_covered_command",
        site_switch="WEB_INFERENCE_ENABLED",
        policy_field="include_inferred",
        requested_field="include_inferred",
    ),
)


_SEARCH_CASE = _PolicyCase(
    "/api/search",
    {"query": "synthetic query", "display_language": "fi"},
    SearchRequest,
    search_commands,
    "run_search_command",
    site_switch="WEB_EMBEDDINGS_ENABLED",
    policy_field="include_semantic",
    requested_field=None,
)

_MODULE_SEARCH_CASE = _PolicyCase(
    "/api/module-search",
    {"query": "synthetic query", "display_language": "fi"},
    ModuleSearchRequest,
    module_commands,
    "run_module_search_command",
    site_switch="WEB_EMBEDDINGS_ENABLED",
    policy_field="include_semantic",
    requested_field=None,
)

_CASE_IDS = (
    "graph",
    "next courses",
    "coverage",
)

_CACHED_READS = (
    _CachedRead(
        "/api/search",
        {"query": "synthetic query", "display_language": "fi"},
        SearchRequest,
        search_commands,
        "run_search_command",
    ),
    _CachedRead(
        "/api/comparison",
        {"course_a": "COMP.CS.100", "course_b": "COMP.CS.200"},
        ComparisonRequest,
        comparison_commands,
        "run_course_comparison_command",
    ),
    _CachedRead(
        "/api/prerequisites",
        {"target_code": "COMP.CS.100"},
        PrerequisiteGraphRequest,
        prerequisite_commands,
        "run_prerequisite_command",
        with_compact_nodes=True,
    ),
    _CachedRead(
        "/api/next-courses",
        {"display_language": "fi"},
        NextCoursesRequest,
        next_courses_commands,
        "run_next_courses_command",
    ),
    _CachedRead(
        "/api/prerequisites-covered",
        {},
        PrerequisitesCoveredRequest,
        prerequisite_coverage,
        "run_prerequisites_covered_command",
    ),
    _CachedRead(
        "/api/recommendations",
        {"display_language": "fi"},
        RecommendationsRequest,
        recommendation_commands,
        "run_recommendations_command",
    ),
    _CachedRead(
        "/api/recommended-modules",
        {"display_language": "fi"},
        RecommendedModulesRequest,
        recommended_module_commands,
        "run_recommended_modules_command",
    ),
    _CachedRead(
        "/api/course-summaries",
        {"identifiers": ["group-a", "group-a"]},
        BaseModel,
        lookup_commands,
        "run_course_summaries_command",
        positional=(("group-a", "group-a"),),
    ),
    _CachedRead("/api/catalogue", {}, BaseModel, lookup_commands, "run_catalogue_command"),
    _CachedRead(
        "/api/study-structure",
        {
            "root_group_ids": ["module-a", "module-b"],
            "module_versions": {"module-a": "module-a-v1"},
        },
        BaseModel,
        study_structure_commands,
        "run_study_structures_command",
        positional=(("module-a", "module-b"),),
    ),
)
_CACHED_IDS = (
    "search",
    "comparison",
    "graph",
    "next-courses",
    "coverage",
    "recommendations",
    "recommended-modules",
    "summaries",
    "catalogue",
    "structures",
)


def _policy_parameters() -> list[pytest.param]:
    """Return one parameter per site policy and requested value on one route."""
    parameters: list[pytest.param] = []
    for case_id, case in zip(_CASE_IDS, _INFERENCE_CASES, strict=True):
        for site in (False, True):
            for requested in (False, True):
                parameters.append(
                    pytest.param(
                        case,
                        site,
                        requested,
                        id=(
                            f"{case_id.replace(' ', '-')}"
                            f"-site-{'on' if site else 'off'}"
                            f"-requested-{'on' if requested else 'off'}"
                        ),
                    )
                )
    for name, case in (("search", _SEARCH_CASE), ("module-search", _MODULE_SEARCH_CASE)):
        for site in (False, True):
            parameters.append(
                pytest.param(case, site, None, id=f"{name}-site-{'on' if site else 'off'}")
            )
    return parameters


def _policy_expected(
    case: _PolicyCase,
    body: dict[str, object],
    site_enabled: bool,
    requested: bool | None,
) -> dict[str, object]:
    """Return the request fields and site policy a policy route delegates to its command."""
    expected = case.model.model_validate(body).model_dump()
    expected[case.policy_field] = (
        site_enabled and bool(requested) if case.requested_field is not None else site_enabled
    )
    if case.drawing_limit:
        expected["max_drawing_elements"] = _DRAWING_LIMIT
        expected["max_compiled_pieces"] = _COMPILED_PIECES_LIMIT
    return expected


@pytest.mark.parametrize(
    "case",
    _FEATURE_READ_CASES,
    ids=("comparison", "recommendations", "recommended-modules"),
)
def test_disabled_embedding_features_refuse_reads(
    monkeypatch: pytest.MonkeyPatch, case: _FeatureReadCase, embeddings_off: None
) -> None:
    """An embeddings-off site refuses each embedding read before its command runs.

    A read that needs no embedding feature still serves the catalogue from the same opened set,
    whose embedding reads are absent.
    """
    monkeypatch.setenv("WEB_INFERENCE_ENABLED", "1")
    refresh_serving_settings()

    def refuse_reached_command(*_args: object, **_kwargs: object) -> None:
        raise AssertionError(f"{case.command} ran while embeddings are off")

    monkeypatch.setattr(case.owner, case.command, refuse_reached_command)

    client = TestClient(app)
    response = client.post(case.endpoint, json=case.body)

    assert response.status_code == 403
    catalogue = client.post("/api/catalogue", json={})
    assert catalogue.status_code == 200
    assert catalogue.json() == {
        "courses": [],
        "modules": [],
        "filter_options": _EMPTY_FILTER_OPTIONS,
        "dataset_identity": resolve_serving_dataset().identity,
    }
    off_cache = serving_caches(resolve_serving_dataset())
    assert off_cache.artifacts.embeddings is None


@pytest.mark.parametrize(
    ("case", "site_enabled", "requested"),
    _policy_parameters(),
)
def test_site_feature_switch_bounds_delegated_policy(
    monkeypatch: pytest.MonkeyPatch,
    case: _PolicyCase,
    site_enabled: bool,
    requested: bool | None,
) -> None:
    """Each read delegates once with its site's feature policy applied to the requested value."""
    site_value = "1" if site_enabled else "0"
    monkeypatch.setenv(
        "WEB_EMBEDDINGS_ENABLED",
        site_value if case.site_switch == "WEB_EMBEDDINGS_ENABLED" else "1",
    )
    monkeypatch.setenv(
        "WEB_INFERENCE_ENABLED",
        site_value if case.site_switch == "WEB_INFERENCE_ENABLED" else "1",
    )
    monkeypatch.setenv("PREREQUISITE_GRAPH_MAX_ELEMENTS", str(_DRAWING_LIMIT))
    monkeypatch.setenv("PREREQUISITE_GRAPH_MAX_COMPILED_PIECES", str(_COMPILED_PIECES_LIMIT))
    monkeypatch.setenv("PREREQUISITE_PATH_MAX_COMPACT_NODES", str(_COMPACT_NODE_LIMIT))
    monkeypatch.setenv(SERVING_GENERATION_ENV, "a" * 32)
    refresh_serving_settings()
    body = {**case.body}
    if case.requested_field is not None:
        body[case.requested_field] = requested
    received: list[dict[str, object]] = []
    serving = resolve_serving_dataset()

    def sentinel(**kwargs: object) -> _SentinelReport:
        received.append(kwargs)
        return _SentinelReport(payload="sentinel")

    monkeypatch.setattr(case.owner, case.command, sentinel)

    response = TestClient(app).post(case.endpoint, json=body)

    assert response.status_code == 200
    expected_response: dict[str, object] = {
        "payload": "sentinel",
        "dataset_identity": serving.identity,
    }
    if case.drawing_limit:
        expected_response["max_compact_nodes"] = _COMPACT_NODE_LIMIT
        expected_response["assumed_course_credits"] = "5"
    assert response.json() == expected_response
    expected = _policy_expected(case, body, site_enabled, requested)
    received_kwargs = received[0]
    assert {name: received_kwargs[name] for name in expected} == expected
    if case.endpoint == "/api/module-search":
        # The module search reads no database. It reads the hub, shared store and preloaded module
        # reads according to the site's embedding switch.
        assert "database_settings" not in received_kwargs
        assert "session_factory" not in received_kwargs
        assert received_kwargs["projection"] is preloaded_lookup_projection()
        assert (
            received_kwargs["inactive_only_versions"]
            is serving_caches(serving).module_reads.inactive_only_versions
        )
        reads = serving_caches(serving).artifacts.embedding_reads() if site_enabled else None
        assert received_kwargs["hub"] == (None if reads is None else reads.hubs[0])
        assert received_kwargs["shared_store"] is (None if reads is None else reads.shared_store)
        return
    assert received_kwargs["database_settings"] == serving.settings
    _assert_shared_read(case.endpoint, serving, received_kwargs)
    if case.endpoint == "/api/search":
        # The search route reads a hub only when the embedding features are on.
        assert (received_kwargs["hub"] is None) is (not site_enabled)


def _write_dataset(state: Path, receipt: DatasetReceipt) -> None:
    """Publish one dataset receipt in its own confined directory."""
    directory = state / "datasets" / receipt.dataset_id
    directory.mkdir(mode=0o700, parents=True)
    atomic_write_private_text(directory / "receipt.json", administrative_json(receipt))


def _select_dataset(state: Path, dataset_id: str) -> None:
    """Point the real selected-dataset pointer at one written receipt."""
    atomic_write_private_text(
        state / "selected-dataset.json",
        administrative_json(DatasetPointer(schema_version=1, dataset_id=dataset_id)),
    )


class _Recorded:
    """One command spy invocation with its positional and keyword arguments."""

    def __init__(self, args: tuple[object, ...], kwargs: dict[str, object]) -> None:
        self.args = args
        self.kwargs = kwargs


def _cached_read_expected(
    case: _CachedRead, serving
) -> tuple[tuple[object, ...], dict[str, object]]:
    """Return the request fields a cached route delegates to its command boundary."""
    if case.endpoint == "/api/study-structure":
        kwargs: dict[str, object] = {
            "allow_unavailable": False,
            "module_versions": case.body["module_versions"],
        }
    elif case.endpoint in (
        "/api/search",
        "/api/comparison",
        "/api/prerequisites",
        "/api/next-courses",
        "/api/prerequisites-covered",
        "/api/recommendations",
        "/api/recommended-modules",
    ):
        kwargs = case.model.model_validate(case.body).model_dump()
    else:
        kwargs = {}
    if case.endpoint == "/api/search":
        kwargs["include_semantic"] = True
    if case.endpoint == "/api/prerequisites":
        kwargs["max_drawing_elements"] = _DRAWING_LIMIT
        kwargs["max_compiled_pieces"] = _COMPILED_PIECES_LIMIT
    if case.endpoint not in ("/api/recommendations", "/api/recommended-modules"):
        kwargs["database_settings"] = serving.settings
    return case.positional, kwargs


@pytest.mark.parametrize("selected", (False, True), ids=("raw", "selected"))
@pytest.mark.parametrize("case", _CACHED_READS, ids=_CACHED_IDS)
def test_cached_reads_report_one_serving_dataset_identity(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path, selected: bool, case: _CachedRead
) -> None:
    """Every cached read reports the identity of the database it resolved, and only that."""
    state = tmp_path / "state"
    initial = sample_receipt(database_name="selected_one")
    returned = DatasetReceipt(
        dataset_id="1" * 32,
        database_name="selected_two",
        predecessor_id="0" * 32,
        kind="returned",
        dump_sha256="d" * 64,
        verification=initial.verification,
    )
    if selected:
        for receipt in (initial, returned):
            _write_dataset(state, receipt)
        _select_dataset(state, initial.dataset_id)
    monkeypatch.setenv("ADMIN_STATE_ROOT", "state")
    monkeypatch.setenv("PREREQUISITE_PATH_MAX_COMPACT_NODES", str(_COMPACT_NODE_LIMIT))
    monkeypatch.setenv("PREREQUISITE_GRAPH_MAX_ELEMENTS", str(_DRAWING_LIMIT))
    monkeypatch.setenv("PREREQUISITE_GRAPH_MAX_COMPILED_PIECES", str(_COMPILED_PIECES_LIMIT))
    monkeypatch.setenv("WEB_EMBEDDINGS_ENABLED", "1")
    monkeypatch.setenv("WEB_INFERENCE_ENABLED", "1")
    monkeypatch.setenv("POSTGRES_DB", "raw_test")
    generation = "a" * 32
    monkeypatch.setenv(SERVING_GENERATION_ENV, generation)
    refresh_serving_settings()
    calls: list[_Recorded] = []

    def sentinel(*args: object, **kwargs: object) -> _SentinelReport:
        calls.append(_Recorded(args, kwargs))
        return _SentinelReport(payload="sentinel")

    monkeypatch.setattr(case.owner, case.command, sentinel)
    client = TestClient(app)
    initial_id = initial.dataset_id if selected else None
    initial_identity = json_sha256([generation, initial_id], ensure_ascii=False)

    feature = client.post("/api/features", json={})
    assert feature.status_code == 200
    assert feature.json()["dataset_identity"] == initial_identity
    assert feature.json()["display_label"] == UNIVERSITIES["example"].display_label
    assert feature.json()["study_plan_script"] == UNIVERSITIES["example"].study_plan_script
    assert feature.json()["study_plan_formats"] == list(UNIVERSITIES["example"].study_plan_formats)
    assert feature.json()["prerequisites_enabled"] is True
    assert feature.json()["instance_key"] == "example"
    if selected:
        assert feature.json()["source_attribution"] == {
            "en": UNIVERSITIES["example"].source_attribution_en,
            "fi": UNIVERSITIES["example"].source_attribution_fi,
        }
    else:
        assert feature.json()["source_attribution"] == EXAMPLE_SOURCE_ATTRIBUTION
    response = client.post(case.endpoint, json=case.body)
    assert response.status_code == 200
    if case.endpoint == "/api/catalogue":
        assert response.json() == {
            "courses": [],
            "modules": [],
            "filter_options": _EMPTY_FILTER_OPTIONS,
            "dataset_identity": initial_identity,
        }
        filters = client.post("/api/catalogue/filters", json={})
        assert filters.json() == {
            "filter_options": _EMPTY_FILTER_OPTIONS,
            "dataset_identity": initial_identity,
        }
        keys = client.post("/api/plan-keys", json={})
        assert keys.json() == {"keys": "AAECAwQ", "dataset_identity": initial_identity}
        assert calls == []
        return
    expected_response: dict[str, object] = {
        "payload": "sentinel",
        "dataset_identity": initial_identity,
    }
    if case.with_compact_nodes:
        expected_response["max_compact_nodes"] = _COMPACT_NODE_LIMIT
        expected_response["assumed_course_credits"] = "5"
    assert response.json() == expected_response
    assert len(calls) == 1

    def served_settings(call: _Recorded):
        if case.endpoint in ("/api/recommendations", "/api/recommended-modules"):
            return resolve_serving_dataset().settings
        return call.kwargs["database_settings"]

    served = served_settings(calls[0])
    assert served.postgres_db == ("selected_one" if selected else "raw_test")
    args, kwargs = _cached_read_expected(case, resolve_serving_dataset())
    assert calls[0].args == args
    assert {name: calls[0].kwargs[name] for name in kwargs} == kwargs
    _assert_shared_read(case.endpoint, resolve_serving_dataset(), calls[0].kwargs)
    # The identity is an opaque digest, and no connection detail reaches either response.
    assert len(initial_identity) == 64
    for name in ("raw_test", "selected_one", "postgres", "password"):
        assert name not in feature.text
        assert name not in response.text

    # A fresh serving generation changes the identity in both database modes.
    generation = "b" * 32
    monkeypatch.setenv(SERVING_GENERATION_ENV, generation)
    refresh_serving_settings()
    next_identity = json_sha256([generation, initial_id], ensure_ascii=False)
    assert client.post("/api/features", json={}).json()["dataset_identity"] == next_identity
    response = client.post(case.endpoint, json=case.body)
    assert response.json()["dataset_identity"] == next_identity
    assert served_settings(calls[-1]).postgres_db == ("selected_one" if selected else "raw_test")

    # A selected receipt switch changes the identity without changing the generation.
    if selected:
        _select_dataset(state, returned.dataset_id)
        refresh_serving_settings()
        switched = json_sha256([generation, returned.dataset_id], ensure_ascii=False)
        assert switched != next_identity
        assert client.post("/api/features", json={}).json()["dataset_identity"] == switched
        response = client.post(case.endpoint, json=case.body)
        assert response.json()["dataset_identity"] == switched
        assert served_settings(calls[-1]).postgres_db == "selected_two"

        # Rewriting the selected receipt without touching the pointer is read on the next request.
        rewritten = returned.model_copy(update={"database_name": "selected_three"})
        atomic_write_private_text(
            state / "datasets" / returned.dataset_id / "receipt.json",
            administrative_json(rewritten),
        )
        refresh_serving_settings()
        response = client.post(case.endpoint, json=case.body)
        assert response.json()["dataset_identity"] == switched
        assert resolve_serving_dataset().settings.postgres_db == "selected_three"
        if case.endpoint != "/api/catalogue":
            assert served_settings(calls[-1]).postgres_db == "selected_three"

    # The ordinary paired resolver and the feature read agree on the resolved identity.
    features = json.loads(client.post("/api/features", json={}).text)
    assert resolve_serving_dataset().identity == features["dataset_identity"]


@pytest.mark.parametrize(
    ("target", "measured"),
    (("group-root", True), ("COMP.CS.100", True), ("comp.cs.100", False)),
    ids=("canonical-id", "official-code", "other-spelling"),
)
def test_graph_read_marks_the_root_id_and_its_official_code_for_measurement(
    monkeypatch: pytest.MonkeyPatch, target: str, measured: bool
) -> None:
    """A graph read is marked for measurement under the root's canonical id or exact official
    code."""
    monkeypatch.setenv(SERVING_GENERATION_ENV, "a" * 32)
    refresh_serving_settings()
    monkeypatch.setattr(
        prerequisite_commands,
        "run_prerequisite_command",
        lambda **_kwargs: _RootedReport(payload="graph"),
    )

    response = TestClient(app).post("/api/prerequisites", json={"target_code": target})

    assert response.status_code == 200
    assert (response.headers.get(MEASURE_GRAPH_HEADER) == "1") is measured


@pytest.mark.parametrize(
    ("target", "measured"),
    (("group-root", True), ("COMP.CS.100", True), ("comp.cs.100", False)),
    ids=("canonical-id", "official-code", "other-spelling"),
)
def test_refused_compile_answers_typed_and_is_measured_like_a_graph(
    monkeypatch: pytest.MonkeyPatch, target: str, measured: bool
) -> None:
    """A compile refusal answers its typed 422 body and is measured under the graph's two target
    spellings."""
    monkeypatch.setenv(SERVING_GENERATION_ENV, "a" * 32)
    refresh_serving_settings()
    summary = CourseSummary(
        group_id="group-root",
        name_en="Course",
        code="COMP.CS.100",
        credits_min=None,
        credits_max=None,
        is_active=True,
        official_url="https://example.invalid",
    )
    projection = LookupProjection(
        courses=(),
        active_courses=(),
        modules=(),
        by_group_id={
            "group-root": RepresentedCourseSummary(
                summary=summary,
                source_version_id="source-v1",
                source_hash="a" * 64,
            )
        },
    )
    monkeypatch.setattr(serving_cache, "_preloaded_projection", projection)

    def refuse(**_kwargs: object) -> object:
        raise PrerequisiteCompileLimitError("group-root")

    monkeypatch.setattr(prerequisite_commands, "run_prerequisite_command", refuse)

    response = TestClient(app).post("/api/prerequisites", json={"target_code": target})

    assert response.status_code == 422
    assert response.json()["reason"] == "graph_too_large"
    assert (response.headers.get(MEASURE_GRAPH_HEADER) == "1") is measured


def test_prerequisites_off_refuses_graph_and_next_courses(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A prerequisites-off site refuses every prerequisite read before its command runs."""
    monkeypatch.setenv("WEB_EMBEDDINGS_ENABLED", "1")
    monkeypatch.setenv("WEB_INFERENCE_ENABLED", "1")
    monkeypatch.setenv("WEB_PREREQUISITES_ENABLED", "0")
    refresh_serving_settings()

    def refuse_reached_command(*_args: object, **_kwargs: object) -> None:
        raise AssertionError("a prerequisites-off route ran its command")

    monkeypatch.setattr(prerequisite_commands, "run_prerequisite_command", refuse_reached_command)
    monkeypatch.setattr(next_courses_commands, "run_next_courses_command", refuse_reached_command)
    monkeypatch.setattr(
        prerequisite_coverage, "run_prerequisites_covered_command", refuse_reached_command
    )
    client = TestClient(app)
    for endpoint, body in (
        ("/api/prerequisites", {"target_code": "COMP.CS.100"}),
        ("/api/next-courses", {"display_language": "fi"}),
        ("/api/prerequisites-covered", {}),
    ):
        response = client.post(endpoint, json=body)
        assert response.status_code == 403
        assert response.json() == {"detail": "Feature disabled"}

    feature = client.post("/api/features", json={})
    assert feature.status_code == 200
    assert feature.json()["prerequisites_enabled"] is False
