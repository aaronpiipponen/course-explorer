"""Public pure recommendation-service proofs over small stored-vector carriers."""

from __future__ import annotations

import uuid
from pathlib import Path

import numpy
import pytest

from course_explorer.config import SearchSettings
from course_explorer.constants import COURSE_EMBEDDING_DIMENSION
from course_explorer.embeddings.centroids import CourseCentroid
from course_explorer.embeddings.module_vectors import ModuleVectors
from course_explorer.embeddings.read import TeachingEmbeddingChunk
from course_explorer.embeddings.shared_store import SharedServingStore
from course_explorer.embeddings.vector_math import unit_row
from course_explorer.enums import (
    DESCRIPTIVE_TEACHING_TEXT_FIELDS,
    TeachingTextField,
    TeachingTextOrigin,
)
from course_explorer.recommendations.service import (
    prepare_recommendation_basis,
    rank_recommendation_candidates,
    recommendations_from_candidates,
    scan_course_centroids,
)
from course_explorer.search.projection import encoded_name_key
from tests.support import course, represented_rows, settings_factory, version

ZERO_HUB = (0.0,) * COURSE_EMBEDDING_DIMENSION


def _chunk(
    group_id: str,
    vector: tuple[float, float],
    *,
    origin=TeachingTextOrigin.OFFICIAL,
    field=TeachingTextField.CONTENT,
    character_count: int = 10,
):
    """Build one chunk carrier whose leading components are the supplied vector."""
    embedding = list(vector) + [0.0] * (COURSE_EMBEDDING_DIMENSION - len(vector))
    return TeachingEmbeddingChunk(
        chunk_id=uuid.uuid5(uuid.NAMESPACE_URL, f"{group_id}/{field}/0"),
        group_id=group_id,
        field=field,
        language="en",
        chunk_index=0,
        text_origin=origin,
        character_count=character_count,
        embedding=tuple(embedding),
    )


def _centroid(
    group_id: str, version_id: str, source_hash: str, unit: numpy.ndarray
) -> CourseCentroid:
    """Build one stored centroid fixture over the fixed embedding dimension."""
    row = numpy.zeros(COURSE_EMBEDDING_DIMENSION, dtype=numpy.float64)
    row[: len(unit)] = unit
    return CourseCentroid(
        group_id=group_id,
        source_version_id=version_id,
        representative_source_hash=source_hash,
        chunk_count=1,
        centroid=tuple(row.tolist()),
    )


def test_recommendations_rank_whole_basis_profile_and_drop_a_duplicated_course(
    tmp_path: Path,
) -> None:
    """Rank by the whole-basis profile and drop a course that duplicates one basis course."""
    records = represented_rows(
        (
            course("basis-one", version("b1", name_en="Basis one")),
            course("basis-two", version("b2", name_en="Basis two")),
            course("aligned", version("a", name_en="Aligned")),
            course("duplicate", version("d", name_en="Duplicate")),
            course("offtopic", version("o", name_en="Off topic")),
        )
    )
    settings = settings_factory(
        SearchSettings,
        RECOMMENDATION_MIN_RELATEDNESS="0.5",
        RECOMMENDATION_NEAR_DUPLICATE_PERCENT="90",
        RECOMMENDATION_OVERLAP_PENALTY_WEIGHT="0.0",
        COMPARISON_OVERLAP_FLOOR="0.0",
        COMPARISON_OVERLAP_CEILING="1.0",
    )
    basis = (_chunk("basis-one", (1.0, 0.0)), _chunk("basis-two", (0.0, 1.0)))
    chunks = (
        _chunk("aligned", (1.0, 1.0), origin=TeachingTextOrigin.DERIVED),
        _chunk("duplicate", (1.0, 0.0)),
        _chunk("offtopic", (-1.0, -1.0)),
    )
    # The scan reads one real store, so the pool is exactly the stored centroid set above the floor.
    by_group = {record.summary.group_id: record for record in records}
    store = SharedServingStore.build(
        tmp_path / "store",
        dataset_key="recommendation-service-test",
        academic_year_start=2026,
        centroids=tuple(
            _centroid(
                group_id,
                by_group[group_id].source_version_id,
                by_group[group_id].source_hash,
                unit_row(numpy.asarray(chunk.embedding, dtype=numpy.float64)),
            )
            for group_id, chunk in zip(("aligned", "duplicate", "offtopic"), chunks, strict=True)
        ),
        module_vectors=ModuleVectors.empty(),
        chunks=(),
    )
    prepared = prepare_recommendation_basis(
        basis,
        hub=ZERO_HUB,
        outcomes_hub=ZERO_HUB,
    )
    hits = scan_course_centroids(store, prepared, excluded_group_ids=(), settings=settings)
    # The floor keeps the aligned and duplicate centroids, and the basis groups are never candidates.
    assert {hit.group_id for hit in hits} == {"aligned", "duplicate"}
    assert (
        scan_course_centroids(store, prepared, excluded_group_ids={"aligned"}, settings=settings)[
            0
        ].group_id
        == "duplicate"
    )
    candidates = rank_recommendation_candidates(hits, records)
    results = recommendations_from_candidates(
        candidates,
        basis,
        _ChunkRows(chunks),
        settings=settings,
        hub=ZERO_HUB,
        outcomes_hub=ZERO_HUB,
        basis=prepared,
        encoded_name_keys={
            record.summary.group_id: encoded_name_key(record, "en") for record in records
        },
    )
    # The scan keeps the aligned and duplicate candidates at this floor, and the scorer drops the
    # duplicate as a near-duplicate of one basis course.
    assert [result.course.group_id for result in results] == ["aligned"]
    assert results[0].relatedness == pytest.approx(100.0)
    assert results[0].overlap_with_basis == pytest.approx(70.7, abs=0.1)
    assert results[0].course.name_en == "Aligned"
    assert results[0].uses_derived_text is True


class _ChunkRows:
    """Small stored-chunk source over the test carriers, keyed by canonical group."""

    def __init__(self, chunks) -> None:
        self._chunks = tuple(
            chunk for chunk in chunks if chunk.field in DESCRIPTIVE_TEACHING_TEXT_FIELDS
        )
        self._spans: dict[str, tuple[int, int]] = {}
        for position, chunk in enumerate(self._chunks):
            start, count = self._spans.get(chunk.group_id, (position, 0))
            self._spans[chunk.group_id] = (start, count + 1)

    def chunk_span(self, triple):
        return self._spans.get(triple[0])

    def descriptive_rows(self, indices):
        selected = [self._chunks[int(index)] for index in indices]
        return (
            numpy.asarray([chunk.embedding for chunk in selected], dtype=numpy.float64),
            numpy.asarray(
                [1 if chunk.field is TeachingTextField.OUTCOMES else 0 for chunk in selected],
                dtype=numpy.int32,
            ),
            numpy.asarray([chunk.character_count for chunk in selected], dtype=numpy.int64),
            numpy.asarray(
                [1 if chunk.text_origin is TeachingTextOrigin.DERIVED else 0 for chunk in selected],
                dtype=numpy.uint8,
            ),
        )
