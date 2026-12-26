"""Read-only composition for one module recommendation list over a discovery basis.

The basis becomes one median-pruned unit vector from the stored course centroids of its courses, and
one native comparison measures it against the stored module version vectors. The command reads no
chunk, no neighbor row and no next-course report, so its cost stays close to flat as the basis
grows. It returns one row per module group holding that group's lowest-rank version among the
build-year versions above the minimum, resolved through the caller's lookup projection, orders the
rows by the basis cosine and then by group id, and cuts them off only at the configured minimum. A
group with no build-year version is not listed. With ``active_only`` a listed version in the
precomputed inactive-only version set is left out. It writes no stored data.
"""

from __future__ import annotations

from collections.abc import Collection

import numpy
from pydantic import BaseModel, ConfigDict, Field

from course_explorer.config import SearchSettings, load_search_settings
from course_explorer.curriculum import ModuleSummary
from course_explorer.embeddings.shared_store import SharedServingStore
from course_explorer.next_courses.commands import (
    prepare_next_course_inputs,
    resolve_chosen_group_ids,
)
from course_explorer.recommendations import native_scorer
from course_explorer.recommendations.service import trimmed_profile
from course_explorer.search.lookup import DisplayLanguage
from course_explorer.search.projection import LookupProjection


class _Model(BaseModel):
    """Frozen, closed DTO base for the recommended-modules contract."""

    model_config = ConfigDict(extra="forbid", frozen=True)


class RecommendedModule(_Model):
    """One module group with its build-year version summary and its similarity meter reading.

    ``relatedness`` is the raw cosine between the basis vector and the listed version's stored
    module vector, mapped onto the meter's 0 to 100 scale between the configured minimum score and
    ``RECOMMENDED_MODULES_SIMILARITY_CEILING``.
    """

    module: ModuleSummary
    relatedness: float = Field(ge=0, le=100)


class RecommendedModulesReport(_Model):
    """One module list's effective minimum score, display language and ordered results."""

    display_language: DisplayLanguage
    min_similarity: float
    results: tuple[RecommendedModule, ...]


def build_year_module_rows(
    shared_store: SharedServingStore, projection: LookupProjection
) -> numpy.ndarray:
    """Return the stored module-vector row positions whose versions hold the build year.

    Every stored version is checked against the projection once in stored row order. A stored
    version with no projected module version raises ``ValueError``.
    """
    index = projection.module_index
    rows: list[int] = []
    for stored_position, version_id in enumerate(shared_store.module_version_ids):
        row_position = index.rows_by_version.get(str(version_id))
        if row_position is None:
            raise ValueError(f"module vector {version_id} has no module version in the projection")
        if index.rows[row_position].in_build_year:
            rows.append(stored_position)
    return numpy.asarray(rows, dtype=numpy.int32)


def run_recommended_modules_command(
    *,
    selected_courses: Collection[str] = (),
    completed_courses: Collection[str] = (),
    custom_courses: Collection[str] = (),
    basis: str = "completed",
    display_language: DisplayLanguage,
    min_similarity: float | None = None,
    active_only: bool = True,
    search_settings: SearchSettings | None = None,
    shared_store: SharedServingStore,
    projection: LookupProjection,
    inactive_only_versions: Collection[str],
    build_year_rows: numpy.ndarray,
) -> RecommendedModulesReport:
    """Return the modules whose stored vectors are closest to the chosen basis.

    The input lists are validated before any settings load or I/O, then resolved in one lookup and
    reduced to canonical sets under the request basis. An empty chosen basis, a basis whose courses
    have no stored centroid, and a dataset with no stored module vector each return an empty report
    that still echoes the effective minimum. Otherwise the basis vector is the median-pruned unit
    mean of the stored centroids, and one native comparison over ``build_year_rows`` answers the
    list. Every build-year row above the threshold is considered, and each module group keeps the
    smallest ``version_rank`` among its threshold-passing rows with that row's own score, so an
    older build-year version that passes while the newest does not is listed. With ``active_only`` a
    version in ``inactive_only_versions`` is dropped. The decision is on the kept version alone. A
    returned vector whose version the projection lacks raises ``ValueError``.
    """
    inputs = prepare_next_course_inputs(
        selected_courses=selected_courses,
        completed_courses=completed_courses,
        custom_courses=custom_courses,
        basis=basis,
        display_language=display_language,
    )
    settings = search_settings if search_settings is not None else load_search_settings()
    threshold = settings.recommended_modules_min_score if min_similarity is None else min_similarity
    chosen = resolve_chosen_group_ids(inputs, projection=projection)
    empty = RecommendedModulesReport(
        display_language=display_language, min_similarity=threshold, results=()
    )
    if not chosen:
        return empty
    points = shared_store.centroid_rows_for_groups(chosen)
    if len(points) == 0 or len(shared_store.module_version_ids) == 0:
        return empty
    basis_vector = trimmed_profile(points)
    rows, scores = native_scorer.compare_vectors(
        shared_store.module_vectors,
        basis_vector,
        min_score=threshold,
        selected_rows=build_year_rows,
    )
    version_ids = shared_store.module_version_ids[rows]
    index = projection.module_index
    # One row per module group: the build-year version with the smallest rank among the rows above
    # the threshold, carrying that row's own score. A group with no build-year version is left out.
    kept: dict[str, tuple[int, str, float]] = {}
    for position, version_id in enumerate(version_ids):
        row_position = index.rows_by_version.get(str(version_id))
        if row_position is None:
            raise ValueError(f"module vector {version_id} has no module version in the projection")
        row = index.rows[row_position]
        group_id = row.summary.group_id
        existing = kept.get(group_id)
        if existing is None or row.version_rank < existing[0]:
            kept[group_id] = (
                row.version_rank,
                row.summary.source_version_id,
                float(scores[position]),
            )
    if active_only:
        kept = {
            group_id: kept_version
            for group_id, kept_version in kept.items()
            if kept_version[1] not in inactive_only_versions
        }
    ordered = sorted(kept.items(), key=lambda item: (-item[1][2], item[0]))
    # The meter's scale is the configured pair, so a minimum override moves only the cut.
    floor_percent = 100 * settings.recommended_modules_min_score
    ceiling_percent = 100 * settings.recommended_modules_similarity_ceiling
    return RecommendedModulesReport(
        display_language=display_language,
        min_similarity=threshold,
        results=tuple(
            RecommendedModule(
                module=index.rows[index.rows_by_version[version_id]].summary,
                # The dot product of two unit rows rounds a few ulps past the unit bound.
                relatedness=native_scorer.calibrated_relatedness(
                    100 * float(numpy.clip(similarity, -1.0, 1.0)),
                    floor_percent=floor_percent,
                    ceiling_percent=ceiling_percent,
                ),
            )
            for group_id, (_rank, version_id, similarity) in ordered
        ),
    )
