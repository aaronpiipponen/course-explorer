"""Hub-centered unit-vector arithmetic shared by centroids, recommendations and module vectors."""

from __future__ import annotations

from collections.abc import Sequence

import numpy

from course_explorer.embeddings.hub import subtract_hub_rows
from course_explorer.enums import TeachingTextField


def unit_row(vector: numpy.ndarray) -> numpy.ndarray:
    """Return one vector's unit form, raising on a zero-length centered vector."""
    norm = float(numpy.sqrt((vector * vector).sum()))
    if norm == 0.0:
        raise ValueError("cannot compare a zero-length centred embedding")
    return vector / norm


# Upper bound on the member rows gathered at once, so a large module list never materializes every
# member row together. A segment larger than the bound forms its own block.
TRIMMED_MEAN_BLOCK_ROWS = 16384


def trimmed_mean_units(
    rows: numpy.ndarray, positions: numpy.ndarray, offsets: numpy.ndarray
) -> numpy.ndarray:
    """Return one median-trimmed unit mean per segment of unit rows.

    Segment `i` is `rows[positions[offsets[i]:offsets[i + 1]]]`, and `offsets` has one more entry
    than there are segments. The rows are used as given. Each result is the unit form of the mean
    of the segment rows whose cosine with the unit form of the whole segment mean reaches the
    segment's median cosine. The recommendation basis profile and the module vectors share this
    formula. A segment with no row, or a zero-length mean, raises `ValueError`.
    """
    sizes = numpy.diff(offsets)
    if bool(numpy.any(sizes == 0)):
        raise ValueError("cannot average an empty segment of embeddings")
    segments = len(sizes)
    result = numpy.empty((segments, rows.shape[1]), dtype=numpy.float64)
    start = 0
    while start < segments:
        end = int(numpy.searchsorted(offsets, offsets[start] + TRIMMED_MEAN_BLOCK_ROWS, "right"))
        end = min(max(end - 1, start + 1), segments)
        local = offsets[start : end + 1] - offsets[start]
        count = sizes[start:end]
        gathered = rows[positions[offsets[start] : offsets[end]]]
        segment_of_row = numpy.repeat(numpy.arange(end - start), count)
        first = local[:-1]
        initial = _unit_sums(numpy.add.reduceat(gathered, first, axis=0))
        consistency = numpy.einsum("ij,ij->i", gathered, initial[segment_of_row])
        ordered = consistency[numpy.lexsort((consistency, segment_of_row))]
        cut = (ordered[first + (count - 1) // 2] + ordered[first + count // 2]) / 2
        kept = consistency >= cut[segment_of_row]
        result[start:end] = _unit_sums(numpy.add.reduceat(gathered * kept[:, None], first, axis=0))
        start = end
    return result


def _unit_sums(sums: numpy.ndarray) -> numpy.ndarray:
    """Return each row of `sums` in unit form, raising on a zero-length row."""
    norms = numpy.sqrt((sums * sums).sum(axis=1))
    if bool(numpy.any(norms == 0.0)):
        raise ValueError("cannot compare a zero-length centred embedding")
    return sums / norms[:, None]


def unit_rows(
    embeddings: Sequence[Sequence[float]],
    fields: Sequence[TeachingTextField],
    hub: Sequence[float],
    outcomes_hub: Sequence[float],
) -> numpy.ndarray:
    """Return one float64 unit row per field-specific hub-centered embedding.

    `embeddings` and `fields` must have the same length, and a zero-length centered row raises
    `ValueError`. The row order follows the supplied embeddings.
    """
    if len(embeddings) != len(fields):
        raise ValueError("embeddings and fields must have the same length")
    if not embeddings:
        return numpy.empty((0, len(hub)), dtype=numpy.float64)
    rows = subtract_hub_rows(embeddings, fields, hub, outcomes_hub)
    norms = numpy.sqrt((rows * rows).sum(axis=1))
    if bool(numpy.any(norms == 0.0)):
        raise ValueError("cannot compare a zero-length centred embedding")
    return rows / norms[:, None]
