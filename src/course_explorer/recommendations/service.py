"""Pure ranking and overlap scoring for request-local recommendation candidates."""

from __future__ import annotations

from collections.abc import Collection, Mapping, Sequence
from dataclasses import dataclass
from typing import Protocol

import numpy
from pydantic import BaseModel, ConfigDict, Field

from course_explorer.config import SearchSettings
from course_explorer.curriculum import CourseSummary, RepresentedCourseSummary
from course_explorer.embeddings.read import TeachingEmbeddingChunk
from course_explorer.embeddings.shared_store import SharedServingStore
from course_explorer.embeddings.vector_math import trimmed_mean_units, unit_row, unit_rows
from course_explorer.enums import DESCRIPTIVE_TEACHING_TEXT_FIELDS


class SimilarityRecommendation(BaseModel):
    """One similarity-based result with its analysis meters.

    `relatedness` is the hub-centered text similarity calibrated for display and `score` the ranking
    score. Both are percentages in `[0, 100]`.
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    course: CourseSummary
    relatedness: float = Field(ge=0, le=100)
    score: float = Field(ge=0, le=100)
    overlap_with_basis: float | None = Field(default=None, ge=0, le=100)
    uses_derived_text: bool


class ChunkRowSource(Protocol):
    """The mapped descriptive chunk rows the native scorer marshals directly."""

    def chunk_span(self, triple: tuple[str, str, str]) -> tuple[int, int] | None:
        """Return one representative's first chunk offset and count, or ``None``."""
        ...

    def descriptive_rows(self, indices: numpy.ndarray) -> tuple[numpy.ndarray, ...]:
        """Return the requested chunk vectors, fields, character counts and derived flags."""
        ...


@dataclass(frozen=True, slots=True)
class CentroidHit:
    """One candidate course whose stored centroid reached the relatedness floor.

    ``group_id``, ``source_version_id`` and ``representative_source_hash`` name the exact
    representative the centroid row was built from.
    """

    group_id: str
    source_version_id: str
    representative_source_hash: str


@dataclass(frozen=True, slots=True)
class RecommendationBasis:
    """The basis chunks and the trimmed profile shared by the prefilter and the scorer."""

    basis_descriptive: tuple[TeachingEmbeddingChunk, ...]
    basis_units: numpy.ndarray
    course_count: int
    profile: numpy.ndarray | None


def rank_recommendation_candidates(
    hits: Sequence[CentroidHit],
    represented: Sequence[RepresentedCourseSummary],
) -> tuple[RepresentedCourseSummary, ...]:
    """Filter to current representative identities, each group once, in first-seen order.

    The centroid scan drops the excluded groups. The caller's ``represented`` read applies the
    activity scope. The native scorer orders the returned pool. Hub-centered relatedness is computed
    and thresholded at the selection step, so (with no result-count cap) the configured relatedness
    floor alone cuts the returned list.
    """
    records = {record.summary.group_id: record for record in represented}
    candidates: dict[str, RepresentedCourseSummary] = {}
    for hit in hits:
        record = records.get(hit.group_id)
        if record is None or (
            hit.source_version_id,
            hit.representative_source_hash,
        ) != (
            record.source_version_id,
            record.source_hash,
        ):
            continue
        candidates.setdefault(hit.group_id, record)
    return tuple(candidates.values())


def _unit_rows(
    chunks: Sequence[TeachingEmbeddingChunk],
    hub: Sequence[float],
    outcomes_hub: Sequence[float],
) -> numpy.ndarray:
    """Return one float64 unit row per chunk after its field's hub is subtracted."""
    return unit_rows(
        [chunk.embedding for chunk in chunks],
        [chunk.field for chunk in chunks],
        hub,
        outcomes_hub,
    )


def trimmed_profile(points: numpy.ndarray) -> numpy.ndarray:
    """Return the whole-basis trimmed unit vector from one point per basis course.

    The points are unit rows in basis order. The vector is the unit form of the mean of the points
    whose cosine with the unit form of the whole mean reaches the basis median cosine, so a broad
    degree's mandatory general strands do not steer the profile. An empty point matrix, a segment
    with no row, or a zero-length mean raises ``ValueError``.
    """
    return trimmed_mean_units(points, numpy.arange(len(points)), numpy.array([0, len(points)]))[0]


def prepare_recommendation_basis(
    basis_chunks: Sequence[TeachingEmbeddingChunk],
    *,
    hub: Sequence[float],
    outcomes_hub: Sequence[float],
) -> RecommendationBasis:
    """Return the normalized basis rows and the trimmed profile of the whole recommendation read."""
    basis_descriptive = tuple(
        chunk for chunk in basis_chunks if chunk.field in DESCRIPTIVE_TEACHING_TEXT_FIELDS
    )
    course_groups: list[str] = []
    course_index: dict[str, int] = {}
    course_rows: list[int] = []
    for chunk in basis_descriptive:
        if chunk.group_id not in course_index:
            course_index[chunk.group_id] = len(course_groups)
            course_groups.append(chunk.group_id)
        course_rows.append(course_index[chunk.group_id])
    basis_units = _unit_rows(basis_descriptive, hub, outcomes_hub)
    if not course_groups:
        return RecommendationBasis(
            basis_descriptive=basis_descriptive,
            basis_units=basis_units,
            course_count=0,
            profile=None,
        )
    course_by_row = numpy.asarray(course_rows, dtype=numpy.intp)
    order = numpy.argsort(course_by_row, kind="stable")
    counts = numpy.bincount(course_by_row, minlength=len(course_groups))
    offsets = numpy.concatenate(([0], numpy.cumsum(counts)))
    ordered_units = basis_units[order]
    points = [
        unit_row(ordered_units[offsets[position] : offsets[position + 1]].mean(axis=0))
        for position in range(len(course_groups))
    ]
    point_matrix = numpy.asarray(points, dtype=numpy.float64)
    # The profile is formed from the basis courses most consistent with the whole basis, so a broad
    # degree's mandatory general strands (languages, thesis, orientation) do not steer it.
    profile = trimmed_profile(point_matrix)
    return RecommendationBasis(
        basis_descriptive=basis_descriptive,
        basis_units=basis_units,
        course_count=len(course_groups),
        profile=profile,
    )


def scan_course_centroids(
    store: SharedServingStore,
    basis: RecommendationBasis,
    *,
    excluded_group_ids: Collection[str],
    settings: SearchSettings,
) -> tuple[CentroidHit, ...]:
    """Return every stored course centroid whose cosine with the basis reaches the floor.

    One native comparison measures the trimmed basis profile against the whole stored centroid
    matrix, so the read runs no neighbor query, no chunk scoring and no per-course Python loop.
    The excluded groups are dropped after the comparison, and the hits keep row order. A basis with
    no profile returns ``()``.
    """
    if basis.profile is None:
        return ()
    from course_explorer.recommendations.native_scorer import compare_vectors

    rows, _scores = compare_vectors(
        store.centroids, basis.profile, min_score=settings.recommendation_min_relatedness
    )
    return tuple(
        CentroidHit(*store.centroid_identities[int(row)])
        for row in rows
        if store.centroid_identities[int(row)][0] not in excluded_group_ids
    )


def recommendations_from_candidates(
    candidates: Sequence[RepresentedCourseSummary],
    basis_chunks: Sequence[TeachingEmbeddingChunk],
    chunk_rows: ChunkRowSource,
    *,
    settings: SearchSettings,
    hub: Sequence[float],
    outcomes_hub: Sequence[float],
    basis: RecommendationBasis | None = None,
    encoded_name_keys: Mapping[str, bytes],
) -> tuple[SimilarityRecommendation, ...]:
    """Rank the pool by whole-basis hub-centered profile similarity and drop re-taught courses.

    Relatedness is the hub-centered cosine between the candidate's centroid and the trimmed basis
    profile: the mean of the basis course centroids that are most consistent with the whole basis
    (at or above the median consistency), so a broad degree's mandatory general strands (languages,
    thesis, orientation) cannot steer the profile. A candidate must relate to the degree's dominant
    subject rather than to one course. The near-duplicate test follows the shared comparison coverage
    rule but applies it to each single basis course, so a course duplicating one taken course is
    removed while a course sharing content with a broad basis is kept.

    Every stored row is float64. The native scorer applies the formula to the candidate array in
    the pool order and returns each retained candidate's relatedness, score, overlap and derived
    flag. A supplied prepared basis is the profile the candidate scan applies. ``encoded_name_keys``
    provides each candidate's precomputed native ordering key by canonical group.
    """
    prepared = (
        basis
        if basis is not None
        else prepare_recommendation_basis(
            basis_chunks,
            hub=hub,
            outcomes_hub=outcomes_hub,
        )
    )
    from course_explorer.recommendations.native_scorer import score_candidates

    return score_candidates(
        candidates,
        chunk_rows,
        settings=settings,
        hub=hub,
        outcomes_hub=outcomes_hub,
        basis=prepared,
        encoded_name_keys=encoded_name_keys,
    )
