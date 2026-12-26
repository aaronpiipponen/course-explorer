"""Contracts for the recommended-modules command: the trimmed basis vector, its cut, its meter and
its activity scope.

The store is a real on-disk artifact set over synthetic one-hot centroids and module vectors, the
projection is the real lookup projection over the in-memory official read double, and the member
lookup is a small stored-list double. No database is opened.
"""

from __future__ import annotations

from decimal import Decimal
from pathlib import Path

import numpy
import pytest

from course_explorer.config import SearchSettings
from course_explorer.constants import COURSE_EMBEDDING_DIMENSION
from course_explorer.curriculum import CatalogueCurriculumPeriod
from course_explorer.embeddings.centroids import CourseCentroid
from course_explorer.embeddings.module_vectors import ModuleVectors
from course_explorer.embeddings.shared_store import SharedServingStore
from course_explorer.instance import UNIVERSITIES
from course_explorer.recommendations import module_commands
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
EARLIER = (CatalogueCurriculumPeriod(id="p2025", academic_year_start=2025),)


def _one_hot(position: int) -> tuple[float, ...]:
    """Return one unit row with a single non-zero component."""
    row = [0.0] * COURSE_EMBEDDING_DIMENSION
    row[position] = 1.0
    return tuple(row)


def _diagonal(first: int, second: int) -> tuple[float, ...]:
    """Return one unit row spread evenly over two components."""
    row = [0.0] * COURSE_EMBEDDING_DIMENSION
    row[first] = row[second] = 2**-0.5
    return tuple(row)


def _centroid(group_id: str, vector: tuple[float, ...]) -> CourseCentroid:
    """Build one stored course centroid fixture."""
    return CourseCentroid(
        group_id=group_id,
        source_version_id=f"{group_id}-v1",
        representative_source_hash="c" * 64,
        chunk_count=1,
        centroid=vector,
    )


def _store(root: Path) -> SharedServingStore:
    """Build one artifact set whose majority basis points at the first component."""
    return SharedServingStore.build(
        root,
        dataset_key="recommended-modules-test",
        academic_year_start=2026,
        centroids=(
            _centroid("course-c1", _one_hot(0)),
            _centroid("course-c2", _one_hot(1)),
            _centroid("course-c3", _one_hot(1)),
        ),
        module_vectors=ModuleVectors(
            version_ids=("a-v1", "b-v1", "c-v1", "d-v1", "a-v0"),
            matrix=numpy.asarray(
                [
                    _one_hot(1),
                    _diagonal(1, 2),
                    _diagonal(1, 3),
                    _one_hot(0),
                    # The older version of `mod-a` reaches the floor but is not the build-year one.
                    _one_hot(1),
                ],
                dtype=numpy.float64,
            ),
        ),
        chunks=(),
    )


def _projection():
    """Build the real lookup projection over the three basis courses and four modules."""
    courses = (
        course("course-c1", version("c1", name_en="Course C1")),
        # An inactive course whose module vector nevertheless reaches the floor.
        course("course-c2", version("c2", name_en="Course C2"), is_active=False),
        course("course-c3", version("c3", name_en="Course C3")),
    )
    curriculum = FakeCurriculum(
        courses,
        summaries_by_activity={None: represented_rows(courses)},
        module_lookup=(
            module_lookup(
                "mod-a",
                module_version(
                    "a-v1",
                    code="A1",
                    name_en="Aligned module",
                    target_credits_min=Decimal("10"),
                    target_credits_max=Decimal("15"),
                    curriculum_periods=PERIOD,
                ),
                module_version(
                    "a-v0",
                    code="A0",
                    name_en="Older aligned module",
                    target_credits_min=Decimal("5"),
                    curriculum_periods=EARLIER,
                ),
            ),
            module_lookup(
                "mod-b",
                module_version(
                    "b-v1",
                    code="B1",
                    name_en="Second aligned module",
                    curriculum_periods=PERIOD,
                ),
            ),
            module_lookup(
                "mod-c",
                module_version(
                    "c-v1",
                    code="C1",
                    name_en="Third aligned module",
                    curriculum_periods=PERIOD,
                ),
            ),
            module_lookup(
                "mod-d",
                module_version(
                    "d-v1",
                    code="D1",
                    name_en="Orthogonal module",
                    curriculum_periods=PERIOD,
                ),
            ),
        ),
    )
    return build_lookup_projection(
        curriculum,
        academic_year_start=2026,
        display_fallback=UNIVERSITIES["example"].display_fallback,
    )


def test_recommended_modules_ranks_the_stored_module_vectors_against_the_trimmed_basis(
    tmp_path: Path,
) -> None:
    """The minority basis course is trimmed, and only the configured floor cuts the list."""

    store = _store(tmp_path / "artifacts")
    projection = _projection()
    settings = settings_factory(
        SearchSettings,
        RECOMMENDED_MODULES_MIN_SCORE="0.5",
        RECOMMENDED_MODULES_SIMILARITY_CEILING="0.9",
    )
    members = FakeModuleMembers({"a-v1": ("course-c1", "course-c3"), "b-v1": ("course-c2",)})
    build_year_rows = module_commands.build_year_module_rows(store, projection)
    inactive_versions = inactive_module_versions(
        members,
        projection.active_by_group_id,
        (row.summary.source_version_id for row in projection.module_index.rows),
    )

    report = module_commands.run_recommended_modules_command(
        completed_courses=("course-c1", "course-c2", "course-c3"),
        display_language="en",
        search_settings=settings,
        shared_store=store,
        projection=projection,
        inactive_only_versions=inactive_versions,
        build_year_rows=build_year_rows,
    )

    # Course C1 disagrees with the other two, so the trim removes it and the module aligned with it
    # falls below the floor while the majority's modules stay, one row per group. `mod-b`'s only
    # member is inactive, so the active-only scope drops it.
    assert [row.module.group_id for row in report.results] == ["mod-a", "mod-c"]
    assert len({row.module.group_id for row in report.results}) == 2
    # The older-year version holds a vector above the floor and is never listed.
    assert {row.module.source_version_id for row in report.results} == {"a-v1", "c-v1"}
    # The meter puts the configured floor at its own percentage, spreads the rest onto the ceiling,
    # and clips an exact match to 100.
    assert report.results[0].relatedness == pytest.approx(100.0, abs=1e-9)
    assert report.results[1].relatedness == pytest.approx(
        50.0 + 50.0 * (2**-0.5 * 100 - 50.0) / (0.9 * 100 - 50.0), abs=1e-9
    )
    assert report.min_similarity == 0.5
    assert report.display_language == "en"
    # The rows carry the build-year version's summary, including the credits it states.
    assert report.results[0].module.source_version_id == "a-v1"
    assert report.results[0].module.credits_min == Decimal("10")
    assert report.results[0].module.credits_max == Decimal("15")
    assert report.results[1].module.credits_min is None

    # The same basis with the activity scope off keeps the module whose only member is inactive, and
    # the meter's scale stays the configured pair under a minimum override.
    wide = module_commands.run_recommended_modules_command(
        completed_courses=("course-c1", "course-c2", "course-c3"),
        display_language="en",
        min_similarity=0.5,
        active_only=False,
        search_settings=settings,
        shared_store=store,
        projection=projection,
        inactive_only_versions=inactive_versions,
        build_year_rows=build_year_rows,
    )
    assert [row.module.group_id for row in wide.results] == ["mod-a", "mod-b", "mod-c"]

    # An empty basis returns an empty report that still names the effective minimum.
    empty = module_commands.run_recommended_modules_command(
        display_language="en",
        search_settings=settings,
        shared_store=store,
        projection=projection,
        inactive_only_versions=inactive_versions,
        build_year_rows=build_year_rows,
    )
    assert empty.results == ()
    assert empty.min_similarity == 0.5


def test_recommended_modules_thresholds_before_ranking_two_build_year_versions(
    tmp_path: Path,
) -> None:
    """A group keeps the lowest-rank build-year version that passes the floor."""
    store = SharedServingStore.build(
        tmp_path / "artifacts",
        dataset_key="recommended-modules-two-versions",
        academic_year_start=2026,
        centroids=(_centroid("course-c1", _one_hot(0)),),
        module_vectors=ModuleVectors(
            version_ids=("x-b", "x-a"),
            matrix=numpy.asarray([_one_hot(1), _one_hot(0)], dtype=numpy.float64),
        ),
        chunks=(),
    )
    courses = (course("course-c1", version("c1", name_en="Course C1")),)
    curriculum = FakeCurriculum(
        courses,
        summaries_by_activity={None: represented_rows(courses)},
        module_lookup=(
            module_lookup(
                "mod-x",
                module_version(
                    "x-b",
                    code="X1",
                    name_en="Newer build-year version",
                    curriculum_periods=PERIOD,
                ),
                module_version(
                    "x-a",
                    code="X1",
                    name_en="Older build-year version",
                    curriculum_periods=PERIOD,
                ),
            ),
        ),
    )
    projection = build_lookup_projection(
        curriculum,
        academic_year_start=2026,
        display_fallback=UNIVERSITIES["example"].display_fallback,
    )
    settings = settings_factory(SearchSettings, RECOMMENDED_MODULES_MIN_SCORE="0.5")
    build_year_rows = module_commands.build_year_module_rows(store, projection)
    assert build_year_rows.tolist() == [0, 1]
    inactive_versions = frozenset()

    report = module_commands.run_recommended_modules_command(
        completed_courses=("course-c1",),
        display_language="en",
        search_settings=settings,
        shared_store=store,
        projection=projection,
        inactive_only_versions=inactive_versions,
        build_year_rows=build_year_rows,
    )

    # The newest build-year version sits below the floor, so the older one is listed with its own
    # score. A floor that both versions pass keeps the newest one.
    assert [row.module.source_version_id for row in report.results] == ["x-a"]
    assert report.results[0].relatedness == pytest.approx(100.0, abs=1e-9)
    every_version = module_commands.run_recommended_modules_command(
        completed_courses=("course-c1",),
        display_language="en",
        min_similarity=-1.0,
        search_settings=settings,
        shared_store=store,
        projection=projection,
        inactive_only_versions=inactive_versions,
        build_year_rows=build_year_rows,
    )
    assert [row.module.source_version_id for row in every_version.results] == ["x-b"]
