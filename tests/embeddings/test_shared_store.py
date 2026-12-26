"""Contract proof for the shared centroid, module vector and descriptive-chunk store."""

from __future__ import annotations

import uuid
from pathlib import Path
from types import SimpleNamespace

import numpy
import pytest

from course_explorer.constants import COURSE_EMBEDDING_DIMENSION
from course_explorer.embeddings.centroids import CourseCentroid
from course_explorer.embeddings.module_vectors import ModuleVectors
from course_explorer.embeddings.read import TeachingEmbeddingChunk
from course_explorer.embeddings.shared_store import SharedServingStore
from course_explorer.enums import TeachingTextField, TeachingTextOrigin


def _centroid(group_id: str) -> CourseCentroid:
    return CourseCentroid(
        group_id=group_id,
        source_version_id=f"{group_id}-version",
        representative_source_hash="a" * 64,
        chunk_count=1,
        centroid=(0.0,) * COURSE_EMBEDDING_DIMENSION,
    )


def test_shared_store_rejects_another_dataset_identity_or_academic_year(
    tmp_path: Path,
) -> None:
    """A store opened under another key or academic year is refused."""
    root = tmp_path / "store"
    module_row = numpy.zeros((1, COURSE_EMBEDDING_DIMENSION))
    module_row[0, 0] = 1.0
    SharedServingStore.build(
        root,
        dataset_key="key-one",
        academic_year_start=2026,
        centroids=(_centroid("course-a"),),
        module_vectors=ModuleVectors(("module-a-version",), module_row),
        chunks=(),
    )

    opened = SharedServingStore.open(root, dataset_key="key-one", academic_year_start=2026)
    assert opened.centroid_identities == (("course-a", "course-a-version", "a" * 64),)
    assert opened.module_version_ids.tolist() == ["module-a-version"]
    assert numpy.array_equal(opened.module_vectors, module_row)

    with pytest.raises(ValueError):
        SharedServingStore.open(root, dataset_key="key-two", academic_year_start=2026)
    with pytest.raises(ValueError):
        SharedServingStore.open(root, dataset_key="key-one", academic_year_start=2027)


def test_shared_chunks_round_trip_arbitrary_language_codes(tmp_path: Path) -> None:
    """A Swedish code and a longer canonical code round-trip through build, open and chunks_for."""
    source_version_id = "course-version-1"
    source_hash = "a" * 64
    vector = (0.5,) + (0.0,) * (COURSE_EMBEDDING_DIMENSION - 1)
    second_vector = (0.25,) + (0.0,) * (COURSE_EMBEDDING_DIMENSION - 1)
    chunks = (
        TeachingEmbeddingChunk(
            chunk_id=uuid.UUID(bytes=b"a" * 15 + b"\x00"),
            group_id="course-a",
            field=TeachingTextField.CONTENT,
            language="sv",
            chunk_index=0,
            text_origin=TeachingTextOrigin.OFFICIAL,
            character_count=12,
            embedding=vector,
            source_version_id=source_version_id,
            representative_source_hash=source_hash,
        ),
        TeachingEmbeddingChunk(
            chunk_id=uuid.uuid4(),
            group_id="course-a",
            field=TeachingTextField.OUTCOMES,
            language="zh-hans",
            chunk_index=2,
            text_origin=TeachingTextOrigin.DERIVED,
            character_count=7,
            embedding=second_vector,
            source_version_id=source_version_id,
            representative_source_hash=source_hash,
        ),
    )
    root = tmp_path / "store"
    SharedServingStore.build(
        root,
        dataset_key="key-one",
        academic_year_start=2026,
        centroids=(),
        module_vectors=ModuleVectors.empty(),
        chunks=chunks,
    )
    assert (root / "chunks.f64.bin").read_bytes()[:8] == b"CSTCHNK2"

    opened = SharedServingStore.open(root, dataset_key="key-one", academic_year_start=2026)
    assert opened.chunk_languages == ("sv", "zh-hans")
    represented = (
        SimpleNamespace(
            summary=SimpleNamespace(group_id="course-a"),
            source_version_id=source_version_id,
            source_hash=source_hash,
        ),
    )
    decoded = opened.chunks_for(represented)
    assert [
        (
            chunk.chunk_id,
            chunk.language,
            chunk.text_origin,
            chunk.chunk_index,
            chunk.character_count,
        )
        for chunk in decoded
    ] == [
        (chunks[0].chunk_id, "sv", TeachingTextOrigin.OFFICIAL, 0, 12),
        (chunks[1].chunk_id, "zh-hans", TeachingTextOrigin.DERIVED, 2, 7),
    ]
    assert all(
        tuple(chunk.embedding) == expected
        for chunk, expected in zip(decoded, (vector, second_vector), strict=True)
    )

    # The structured record view answers the requested row order with the marshalling fields.
    row_vectors, fields, characters, derived = opened.descriptive_rows(
        numpy.asarray([1, 0], dtype=numpy.intp)
    )
    assert numpy.array_equal(row_vectors, numpy.asarray([second_vector, vector]))
    assert fields.tolist() == [1, 0]
    assert fields.dtype == numpy.int32
    assert characters.tolist() == [7, 12]
    assert characters.dtype == numpy.int64
    assert derived.tolist() == [1, 0]
    assert derived.dtype == numpy.uint8
    empty_vectors, empty_fields, empty_characters, empty_derived = opened.descriptive_rows(
        numpy.empty(0, dtype=numpy.intp)
    )
    assert empty_vectors.shape == (0, COURSE_EMBEDDING_DIMENSION)
    assert empty_fields.shape == (0,)
    assert empty_characters.shape == (0,)
    assert empty_derived.shape == (0,)

    # A foreign magic fails with rebuild guidance.
    raw = bytearray((root / "chunks.f64.bin").read_bytes())
    raw[:8] = b"CSTCHNK1"
    (root / "chunks.f64.bin").write_bytes(bytes(raw))
    with pytest.raises(ValueError):
        SharedServingStore.open(root, dataset_key="key-one", academic_year_start=2026)
