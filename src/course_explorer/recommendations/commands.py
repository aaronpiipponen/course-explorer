"""Read-only composition for one deduplicated similarity recommendation report."""

from __future__ import annotations

from collections.abc import Collection, Sequence

from pydantic import BaseModel, ConfigDict

from course_explorer.config import SearchSettings, load_search_settings
from course_explorer.curriculum import RepresentedCourseSummary
from course_explorer.embeddings.shared_store import SharedServingStore
from course_explorer.next_courses.commands import (
    prepare_next_course_inputs,
    resolve_chosen_group_ids,
)
from course_explorer.recommendations.service import (
    SimilarityRecommendation,
    prepare_recommendation_basis,
    rank_recommendation_candidates,
    recommendations_from_candidates,
    scan_course_centroids,
)
from course_explorer.search.lookup import DisplayLanguage
from course_explorer.search.projection import LookupProjection


class RecommendationsReport(BaseModel):
    """Deduplicated similarity recommendations for one request."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    similarity_results: tuple[SimilarityRecommendation, ...]


def _represented_records(
    projection: LookupProjection,
    group_ids: Collection[str],
    *,
    active_only: bool | None,
) -> tuple[RepresentedCourseSummary, ...]:
    """Return the represented records of one identity scope from the projection."""
    records = (
        projection.by_group_id[group_id]
        for group_id in sorted(group_ids)
        if group_id in projection.by_group_id
    )
    if active_only is True:
        return tuple(record for record in records if record.summary.is_active)
    return tuple(records)


def run_recommendations_command(
    *,
    selected_courses: Collection[str] = (),
    completed_courses: Collection[str] = (),
    custom_courses: Collection[str] = (),
    basis: str = "completed",
    display_language: DisplayLanguage,
    active_only: bool = True,
    search_settings: SearchSettings | None = None,
    hub: Sequence[float] | None = None,
    outcomes_hub: Sequence[float] | None = None,
    shared_store: SharedServingStore,
    projection: LookupProjection,
) -> RecommendationsReport:
    """Return the courses whose stored centroids are closest to the chosen basis.

    The chosen basis list is the completed set, the selected set, or the custom list, and it is the
    only exclusion: the command runs no next-course calculation. Candidates come from one scan of
    the stored course centroids at the configured relatedness floor. The shared store answers every
    descriptive chunk read from the opened artifact set, including the basis chunks, so the command
    opens no database session. The required projection answers the input resolution and the basis
    and candidate representative records, and its encoded ordering keys feed the scorer. A supplied
    search settings object is used as given, and one the caller omits is loaded here. The hub pair
    is the opened serving artifact set's pair. The chunk reads select the content and learning
    outcomes rows alone.
    """
    inputs = prepare_next_course_inputs(
        selected_courses=selected_courses,
        completed_courses=completed_courses,
        custom_courses=custom_courses,
        basis=basis,
        display_language=display_language,
        active_only=active_only,
    )
    search_settings = search_settings or load_search_settings()
    chosen_ids = resolve_chosen_group_ids(inputs, projection=projection)
    if not chosen_ids:
        return RecommendationsReport(similarity_results=())
    if hub is None or outcomes_hub is None:
        raise ValueError("recommendations require the serving artifact hub pair")
    basis_records = _represented_records(projection, chosen_ids, active_only=None)
    basis_chunks = shared_store.chunks_for(basis_records)
    if not basis_chunks:
        return RecommendationsReport(similarity_results=())
    basis = prepare_recommendation_basis(
        basis_chunks,
        hub=hub,
        outcomes_hub=outcomes_hub,
    )
    hits = scan_course_centroids(
        shared_store,
        basis,
        excluded_group_ids=chosen_ids,
        settings=search_settings,
    )
    if not hits:
        return RecommendationsReport(similarity_results=())
    represented = _represented_records(
        projection,
        {hit.group_id for hit in hits},
        active_only=True if active_only else None,
    )
    candidates = rank_recommendation_candidates(hits, represented)
    similarity_results = recommendations_from_candidates(
        candidates,
        basis_chunks,
        shared_store,
        settings=search_settings,
        hub=hub,
        outcomes_hub=outcomes_hub,
        basis=basis,
        encoded_name_keys=projection.encoded_name_keys[display_language],
    )
    return RecommendationsReport(similarity_results=similarity_results)
