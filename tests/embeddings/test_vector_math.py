"""Contract proof for the median-trimmed unit mean shared by recommendations and module vectors."""

from __future__ import annotations

import numpy
import pytest

from course_explorer.embeddings import vector_math
from course_explorer.embeddings.vector_math import trimmed_mean_units


def _plain(rows: numpy.ndarray) -> numpy.ndarray:
    initial = rows.mean(axis=0)
    initial /= numpy.linalg.norm(initial)
    consistency = rows @ initial
    kept = rows[consistency >= numpy.median(consistency)].mean(axis=0)
    return kept / numpy.linalg.norm(kept)


def test_trimmed_mean_units_matches_per_segment_median_trim(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Segments of one, two, five and shared rows equal the plain formula, in one block or several."""
    generator = numpy.random.default_rng(7)
    rows = generator.normal(size=(8, 6))
    rows /= numpy.linalg.norm(rows, axis=1)[:, None]
    positions = numpy.array([0, 1, 2, 3, 4, 5, 6, 7, 2, 0, 6, 7, 1])
    offsets = numpy.array([0, 1, 3, 8, 13])

    whole = trimmed_mean_units(rows, positions, offsets)
    monkeypatch.setattr(vector_math, "TRIMMED_MEAN_BLOCK_ROWS", 3)
    blocks = trimmed_mean_units(rows, positions, offsets)

    for result in (whole, blocks):
        assert result.shape == (4, 6)
        for index in range(4):
            segment = rows[positions[offsets[index] : offsets[index + 1]]]
            assert numpy.allclose(result[index], _plain(segment), rtol=0, atol=1e-12)
            assert numpy.isclose(numpy.linalg.norm(result[index]), 1.0)
