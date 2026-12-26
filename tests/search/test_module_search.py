"""Contracts for module search: the merge of the four methods and the lexical-only reports.

The lookup arithmetic is the course search's, so these tests record the merged report over a small
module projection, a real native vector comparison and a recording embedding provider.
"""

from __future__ import annotations

from decimal import Decimal

import numpy
import pytest

from course_explorer.config import SearchSettings
from course_explorer.curriculum import CatalogueCurriculumPeriod
from course_explorer.embeddings.provider import EmbeddingRequestError
from course_explorer.instance import UNIVERSITIES
from course_explorer.search.lookup import ModuleLookupService
from course_explorer.search.module_commands import run_module_search_command
from course_explorer.search.module_search import ModuleSearchService, ModuleSemanticSearch
from course_explorer.search.projection import build_lookup_projection
from course_explorer.study_structure.activity import inactive_module_versions
from tests.search._lookup_support import module_lookup, module_version
from tests.support import (
    FakeCurriculum,
    FakeModuleMembers,
    course,
    represented_rows,
    settings_factory,
    version,
)

pytestmark = pytest.mark.usefixtures("native_serving_libraries")

PERIOD = (CatalogueCurriculumPeriod(id="p2026", academic_year_start=2026),)
TWO_YEARS = (
    CatalogueCurriculumPeriod(id="p2025", academic_year_start=2025),
    CatalogueCurriculumPeriod(id="p2026", academic_year_start=2026),
)
HUB = (0.5, 0.0, 0.0, 0.0)
RAW_QUERY = (1.5, 0.5, 0.0, 0.0)


class QueryProvider:
    """Embedding provider returning one fixed raw query vector, or failing the request."""

    def __init__(self, *, fail: bool = False) -> None:
        self._fail = fail

    def embed(self, texts):
        if self._fail:
            raise EmbeddingRequestError("synthetic failure")
        return (RAW_QUERY,)


def _version(
    source_version_id: str,
    *,
    periods: tuple[CatalogueCurriculumPeriod, ...] = PERIOD,
    **fields: object,
):
    return module_version(source_version_id, curriculum_periods=periods, **fields)


def _projection():
    curriculum = FakeCurriculum(
        (),
        summaries_by_activity={None: ()},
        module_lookup=(
            module_lookup(
                "by-code",
                _version(
                    "v1",
                    code="ASTRONOMY",
                    name_fi="Kaukoputket",
                    target_credits_min=Decimal("10"),
                    target_credits_max=Decimal("15"),
                ),
            ),
            module_lookup(
                "by-name",
                _version(
                    "v2",
                    code="B2",
                    name_fi="Introduction to Astronomy",
                    periods=TWO_YEARS,
                ),
            ),
            module_lookup("by-typo", _version("v3", code="B3", name_fi="Astronomi")),
            module_lookup("by-vector", _version("v4", code="B4", name_fi="Kosmos")),
            module_lookup("far", _version("v5", code="B5", name_fi="Sanakirjat")),
            module_lookup(
                "two-versions",
                _version("v6a", code="B6", name_fi="Astronomy lab"),
                _version("v6b", code="B6", name_fi="Astronomy lab two"),
            ),
            module_lookup(
                "later-version",
                _version("v7a", code="B7", name_fi="Astronomy field work"),
                _version(
                    "v7b",
                    code="B7",
                    name_fi="Astronomy field work",
                    periods=(CatalogueCurriculumPeriod(id="p2027", academic_year_start=2027),),
                ),
            ),
        ),
    )
    return build_lookup_projection(
        curriculum,
        academic_year_start=2026,
        display_fallback=UNIVERSITIES["example"].display_fallback,
    )


def _service(settings: SearchSettings, projection, provider) -> ModuleSearchService:
    version_ids = numpy.asarray(["v2", "v4", "v5"])
    matrix = numpy.asarray([[0.0, 1.0, 0.0, 0.0], [1.0, 0.0, 0.0, 0.0], [0.0, 0.0, 1.0, 0.0]])
    semantic = (
        None
        if provider is None
        else ModuleSemanticSearch(provider, HUB, matrix, version_ids, settings)
    )
    return ModuleSearchService(
        semantic, ModuleLookupService(settings, projection=projection), projection, settings
    )


def test_module_search_merges_the_four_methods_one_row_per_matching_version() -> None:
    settings = settings_factory(SearchSettings, MODULE_SEMANTIC_SEARCH_MIN_SCORE="0.40")
    projection = _projection()
    service = _service(settings, projection, QueryProvider())

    report = service.search("astronomy", display_language="fi")

    versions = [result.module.source_version_id for result in report.results]
    # Two versions of one group each answer as their own row.
    assert sorted(versions) == sorted({"v1", "v2", "v3", "v4", "v6a", "v6b", "v7a", "v7b"})
    by_version = {result.module.source_version_id: result for result in report.results}
    tiers = {method: index for index, method in enumerate(settings.search_tier_priority)}
    for result in report.results:
        assert list(result.match_sources) == sorted(result.match_sources, key=tiers.__getitem__)
    assert by_version["v1"].match_sources[0] == "exact_code"
    assert by_version["v3"].match_sources == ("fuzzy_name",)
    assert by_version["v3"].fuzzy_score is not None
    assert by_version["v4"].match_sources == ("semantic",)
    assert "semantic" not in by_version["v6a"].match_sources
    assert "semantic" not in by_version["v6b"].match_sources
    # The row carries its own version's target credits, and a version that states none keeps them
    # absent. The years and the rank are the row's own.
    assert by_version["v1"].module.credits_min == Decimal("10")
    assert by_version["v1"].module.credits_max == Decimal("15")
    assert by_version["v1"].academic_year_starts == (2026,)
    assert by_version["v1"].version_rank == 0
    assert by_version["v2"].module.credits_min is None
    assert by_version["v2"].academic_year_starts == (2025, 2026)
    assert by_version["v2"].version_rank == 0
    # Both versions of the group hold the build year, so the greater id is rank 0.
    assert by_version["v6a"].version_rank == 1
    assert by_version["v6b"].version_rank == 0
    # Any year puts the build year's version before the newer one.
    assert by_version["v7b"].version_rank == 0
    assert by_version["v7a"].any_year_rank == 0
    assert by_version["v7b"].any_year_rank == 1
    centred = numpy.asarray(RAW_QUERY) - numpy.asarray(HUB)
    unit = centred / numpy.linalg.norm(centred)
    assert by_version["v4"].semantic_score == pytest.approx(float(unit[0]), abs=1e-12)
    assert by_version["v2"].semantic_score == pytest.approx(float(unit[1]), abs=1e-12)
    assert report.semantic_available

    raised = service.search("astronomy", display_language="fi", semantic_min_score=0.6)
    assert report.semantic_min_score == 0.40
    assert raised.semantic_min_score == 0.6
    assert "v2" in {r.module.source_version_id for r in raised.results}
    assert (
        next(r for r in raised.results if r.module.source_version_id == "v2").semantic_score is None
    )


def test_module_search_without_semantic_or_with_a_failed_query_embedding_keeps_the_lexical_matches() -> (
    None
):
    settings = settings_factory(SearchSettings, MODULE_SEMANTIC_SEARCH_MIN_SCORE="0.40")
    projection = _projection()

    lexical = _service(settings, projection, None).search("astronomy", display_language="fi")
    failed = _service(settings, projection, QueryProvider(fail=True)).search(
        "astronomy", display_language="fi"
    )

    assert "semantic" not in lexical.tier_priority
    assert not lexical.semantic_available
    assert failed.tier_priority == settings.search_tier_priority
    assert not failed.semantic_available
    assert failed.results == lexical.results
    assert {r.module.source_version_id for r in lexical.results} == {
        "v1",
        "v2",
        "v3",
        "v6a",
        "v6b",
        "v7a",
        "v7b",
    }


def test_module_search_leaves_out_modules_whose_members_are_all_inactive() -> None:
    """Active only drops a matched version whose stored members are all inactive."""
    curriculum = FakeCurriculum(
        (
            course("course-active", version("ca", name_en="Active member")),
            course("course-inactive", version("ci", name_en="Inactive member"), is_active=False),
        ),
        summaries_by_activity={
            None: represented_rows(
                (
                    course("course-active", version("ca", name_en="Active member")),
                    course(
                        "course-inactive",
                        version("ci", name_en="Inactive member"),
                        is_active=False,
                    ),
                )
            )
        },
        module_lookup=(
            module_lookup("kept", _version("v-kept", code="K1", name_fi="Astronomia")),
            module_lookup("dropped", _version("v-dropped", code="D1", name_fi="Astronomia")),
        ),
    )
    projection = build_lookup_projection(
        curriculum,
        academic_year_start=2026,
        display_fallback=UNIVERSITIES["example"].display_fallback,
    )
    members = FakeModuleMembers(
        {"v-kept": ("course-active", "course-inactive"), "v-dropped": ("course-inactive",)}
    )
    inactive_versions = inactive_module_versions(
        members,
        projection.active_by_group_id,
        (row.summary.source_version_id for row in projection.module_index.rows),
    )
    settings = settings_factory(SearchSettings)

    active_only = run_module_search_command(
        "astronomia",
        display_language="fi",
        include_semantic=False,
        include_inactive=False,
        search_settings=settings,
        projection=projection,
        inactive_only_versions=inactive_versions,
    )
    assert [result.module.source_version_id for result in active_only.results] == ["v-kept"]

    every_module = run_module_search_command(
        "astronomia",
        display_language="fi",
        include_semantic=False,
        include_inactive=True,
        search_settings=settings,
        projection=projection,
        inactive_only_versions=inactive_versions,
    )
    assert {result.module.source_version_id for result in every_module.results} == {
        "v-kept",
        "v-dropped",
    }
