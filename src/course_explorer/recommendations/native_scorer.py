"""Load and marshal the native recommendation scorer.

The loader maps one shared library built by ``scripts/build_native.py``. A missing library or a
mismatched format version raises ``ValueError`` naming the build command, and a failed native call
raises ``ValueError`` with the library's last error message. The function marshals the prepared
basis, the trimmed profile and the ordering keys, and reads each candidate's descriptive chunk rows
straight from the shared serving store. It returns the `SimilarityRecommendation` DTOs defined by
``course_explorer.recommendations.service``. The loader also compares one unit query row with a
stored matrix of unit rows.
"""

from __future__ import annotations

import ctypes
from collections.abc import Callable, Mapping, Sequence
from pathlib import Path

import numpy

from course_explorer import administration, native_library
from course_explorer.config import SearchSettings
from course_explorer.curriculum import RepresentedCourseSummary
from course_explorer.enums import TeachingTextOrigin
from course_explorer.recommendations.service import (
    ChunkRowSource,
    RecommendationBasis,
    SimilarityRecommendation,
)

# Format version the loaded scorer library must report.
FORMAT_VERSION = 4


def calibrated_relatedness(
    raw_percent: float, *, floor_percent: float, ceiling_percent: float
) -> float:
    """Map one raw cosine percentage onto a displayed similarity scale.

    The floor keeps its own percentage and the configured ceiling reads as 100, so a close match
    lands in the high nineties while the weakest kept value stays low. The map is monotone, so it
    changes no order or cut.
    """
    ratio = min(
        1.0,
        max(0.0, (raw_percent - floor_percent) / (ceiling_percent - floor_percent)),
    )
    return floor_percent + (100.0 - floor_percent) * ratio


class ScoreRequest(ctypes.Structure):
    """The scorer request layout shared with the native library."""

    _fields_ = [
        ("dim", ctypes.c_int32),
        ("basis_rows", ctypes.c_int32),
        ("basis_courses", ctypes.c_int32),
        ("candidate_count", ctypes.c_int32),
        ("chunk_count", ctypes.c_int32),
        ("basis_derived", ctypes.c_int32),
        ("min_relatedness", ctypes.c_double),
        ("near_duplicate_percent", ctypes.c_double),
        ("overlap_floor", ctypes.c_double),
        ("overlap_ceiling", ctypes.c_double),
        ("overlap_weight", ctypes.c_double),
        ("basis_units", ctypes.c_void_p),
        ("basis_course_of_row", ctypes.c_void_p),
        ("profile", ctypes.c_void_p),
        ("hub", ctypes.c_void_p),
        ("outcomes_hub", ctypes.c_void_p),
        ("candidate_offsets", ctypes.c_void_p),
        ("chunk_embeddings", ctypes.c_void_p),
        ("chunk_field", ctypes.c_void_p),
        ("chunk_characters", ctypes.c_void_p),
        ("chunk_derived", ctypes.c_void_p),
        ("key_blob", ctypes.c_void_p),
        ("key_offsets", ctypes.c_void_p),
    ]


class ScoreResult(ctypes.Structure):
    """The scorer result layout shared with the native library."""

    _fields_ = [
        ("candidate_index", ctypes.c_int32),
        ("relatedness", ctypes.c_double),
        ("score", ctypes.c_double),
        ("overlap", ctypes.c_double),
        ("has_overlap", ctypes.c_uint8),
        ("uses_derived", ctypes.c_uint8),
    ]


def _library_path() -> Path:
    return administration.repository_root() / "native" / "libcourse_recommendation.so"


def _configure(library: ctypes.CDLL) -> Callable[[], int]:
    library.course_recommendation_version.restype = ctypes.c_int32
    library.course_recommendation_score.restype = ctypes.c_int32
    library.course_recommendation_score.argtypes = [
        ctypes.POINTER(ScoreRequest),
        ctypes.POINTER(ScoreResult),
        ctypes.c_int32,
    ]
    library.course_recommendation_compare.restype = ctypes.c_int32
    library.course_recommendation_compare.argtypes = [
        ctypes.c_void_p,
        ctypes.c_int32,
        ctypes.c_int32,
        ctypes.c_void_p,
        ctypes.c_double,
        ctypes.c_void_p,
        ctypes.c_void_p,
        ctypes.c_int32,
        ctypes.c_void_p,
        ctypes.c_int32,
    ]
    library.course_recommendation_last_error.restype = ctypes.c_char_p
    return library.course_recommendation_version


def _load() -> ctypes.CDLL:
    return native_library.load(_library_path(), FORMAT_VERSION, _configure)


def _pointer(array: numpy.ndarray | None) -> ctypes.c_void_p | None:
    return None if array is None else ctypes.c_void_p(array.ctypes.data)


def compare_vectors(
    matrix: numpy.ndarray,
    query: numpy.ndarray,
    *,
    min_score: float,
    selected_rows: numpy.ndarray | None = None,
) -> tuple[numpy.ndarray, numpy.ndarray]:
    """Return the rows of a unit-row matrix whose dot product with a unit query reaches a minimum.

    The result is the int32 row indices and the float64 dots in matrix row order. With
    ``selected_rows``, only those matrix row positions are compared and the result keeps the
    selection order with the original matrix row index of each qualifying row. The caller supplies
    unit rows and a unit query, and nothing here normalizes or orders them.
    """
    rows, dim = matrix.shape
    if selected_rows is None:
        selection = None
        selection_count = 0
        capacity = rows
    else:
        selection = numpy.ascontiguousarray(selected_rows, dtype=numpy.int32)
        if selection.ndim != 1:
            raise ValueError("selected_rows must be a one-dimensional index array")
        selection_count = len(selection)
        capacity = selection_count
    matrix_array = numpy.ascontiguousarray(matrix, dtype=numpy.float64)
    query_array = numpy.ascontiguousarray(query, dtype=numpy.float64)
    row_indices = numpy.empty(capacity, dtype=numpy.int32)
    scores = numpy.empty(capacity, dtype=numpy.float64)
    library = _load()
    count = library.course_recommendation_compare(
        _pointer(matrix_array),
        rows,
        dim,
        _pointer(query_array),
        float(min_score),
        _pointer(row_indices),
        _pointer(scores),
        capacity,
        _pointer(selection),
        selection_count,
    )
    if count < 0:
        message = library.course_recommendation_last_error()
        raise ValueError(message.decode() if message is not None else "native comparison failed")
    return row_indices[:count], scores[:count]


def score_candidates(
    candidates: Sequence[RepresentedCourseSummary],
    chunk_rows: ChunkRowSource,
    *,
    settings: SearchSettings,
    hub: Sequence[float],
    outcomes_hub: Sequence[float],
    basis: RecommendationBasis,
    encoded_name_keys: Mapping[str, bytes],
) -> tuple[SimilarityRecommendation, ...]:
    """Return the ranked recommendation DTOs from one native call.

    The candidate chunk row indices are built in one vectorized step from the candidate spans, and
    zero-count candidates contribute no index. ``encoded_name_keys`` supplies each candidate's
    precomputed ordering key record by canonical group.
    """
    if basis.profile is None:
        return ()
    dim = len(hub)
    position: dict[str, int] = {}
    for chunk in basis.basis_descriptive:
        position.setdefault(chunk.group_id, len(position))
    basis_course_of_row = numpy.asarray(
        [position[chunk.group_id] for chunk in basis.basis_descriptive], dtype=numpy.int32
    )
    basis_units = numpy.ascontiguousarray(basis.basis_units, dtype=numpy.float64)
    profile = numpy.ascontiguousarray(basis.profile, dtype=numpy.float64)
    hub_array = numpy.ascontiguousarray(hub, dtype=numpy.float64)
    outcomes_array = numpy.ascontiguousarray(outcomes_hub, dtype=numpy.float64)

    starts: list[int] = []
    counts: list[int] = []
    for record in candidates:
        span = chunk_rows.chunk_span(
            (record.summary.group_id, record.source_version_id, record.source_hash)
        )
        start, count = span if span is not None else (0, 0)
        starts.append(int(start))
        counts.append(int(count))
    counts_array = numpy.asarray(counts, dtype=numpy.intp)
    offsets_array = numpy.concatenate(([0], numpy.cumsum(counts_array))).astype(numpy.int32)
    total_chunks = int(offsets_array[-1])
    if total_chunks:
        starts_array = numpy.asarray(starts, dtype=numpy.intp)
        candidate_of_position = numpy.repeat(
            numpy.arange(len(candidates), dtype=numpy.intp), counts_array
        )
        block_starts = numpy.repeat(numpy.cumsum(counts_array) - counts_array, counts_array)
        within = numpy.arange(total_chunks, dtype=numpy.intp) - block_starts
        indices = starts_array[candidate_of_position] + within
    else:
        indices = numpy.empty(0, dtype=numpy.intp)
    embeddings, fields, characters, derived = chunk_rows.descriptive_rows(indices)
    embeddings = numpy.ascontiguousarray(embeddings, dtype=numpy.float64)

    blob = bytearray()
    key_offsets: list[int] = []
    for record in candidates:
        key_offsets.append(len(blob))
        blob += encoded_name_keys[record.summary.group_id]
    key_offsets.append(len(blob))
    key_blob = (ctypes.c_char * len(blob)).from_buffer(blob)
    key_offsets_array = numpy.asarray(key_offsets, dtype=numpy.int64)

    request = ScoreRequest(
        dim=dim,
        basis_rows=len(basis.basis_descriptive),
        basis_courses=basis.course_count,
        candidate_count=len(candidates),
        chunk_count=total_chunks,
        basis_derived=1
        if any(chunk.text_origin is TeachingTextOrigin.DERIVED for chunk in basis.basis_descriptive)
        else 0,
        min_relatedness=float(settings.recommendation_min_relatedness),
        near_duplicate_percent=float(settings.recommendation_near_duplicate_percent),
        overlap_floor=float(settings.comparison_overlap_floor),
        overlap_ceiling=float(settings.comparison_overlap_ceiling),
        overlap_weight=float(settings.recommendation_overlap_penalty_weight),
        basis_units=_pointer(basis_units),
        basis_course_of_row=_pointer(basis_course_of_row),
        profile=_pointer(profile),
        hub=_pointer(hub_array),
        outcomes_hub=_pointer(outcomes_array),
        candidate_offsets=_pointer(offsets_array),
        chunk_embeddings=_pointer(embeddings),
        chunk_field=_pointer(fields),
        chunk_characters=_pointer(characters),
        chunk_derived=_pointer(derived),
        key_blob=ctypes.cast(key_blob, ctypes.c_void_p),
        key_offsets=_pointer(key_offsets_array),
    )
    library = _load()
    results = (ScoreResult * max(1, len(candidates)))()
    count = library.course_recommendation_score(ctypes.byref(request), results, len(candidates))
    if count < 0:
        message = library.course_recommendation_last_error()
        raise ValueError(message.decode() if message is not None else "native scorer failed")
    floor_percent = settings.recommendation_min_relatedness * 100
    ceiling_percent = settings.recommendation_relatedness_ceiling * 100
    output = []
    for index in range(count):
        result = results[index]
        record = candidates[result.candidate_index]
        output.append(
            SimilarityRecommendation(
                course=record.summary,
                relatedness=calibrated_relatedness(
                    result.relatedness,
                    floor_percent=floor_percent,
                    ceiling_percent=ceiling_percent,
                ),
                score=result.score,
                overlap_with_basis=result.overlap if result.has_overlap else None,
                uses_derived_text=bool(result.uses_derived),
            )
        )
    return tuple(output)
