"""Unit vectors of module versions, built from the centroids of each version's member courses.

A module version's vector is the median-trimmed unit mean of its member courses' centroids, the same
formula the recommendation basis uses. Course centroids exclude prerequisite text, so a module
version vector does too. A member course with no centroid is left out of its version's mean, and a
version with no member that has a centroid has no vector.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

import numpy

from course_explorer.constants import COURSE_EMBEDDING_DIMENSION
from course_explorer.embeddings.centroids import CourseCentroid
from course_explorer.embeddings.vector_math import trimmed_mean_units
from course_explorer.study_structure.members import ModuleMemberSets


@dataclass(frozen=True, slots=True)
class ModuleVectors:
    """One float64 unit row per module version that has a vector, in `version_ids` order."""

    version_ids: tuple[str, ...]
    matrix: numpy.ndarray

    @classmethod
    def empty(cls) -> ModuleVectors:
        """Return the vectors of a build with no module vector."""
        return cls((), numpy.empty((0, COURSE_EMBEDDING_DIMENSION), dtype=numpy.float64))


def compute_module_vectors(
    member_sets: ModuleMemberSets, centroids: Sequence[CourseCentroid]
) -> ModuleVectors:
    """Return the vector of every module version with a member that has a centroid.

    `centroids` must be ordered by group id. The remaining versions keep the order of
    `member_sets`.
    """
    if not centroids or not member_sets.member_group_ids:
        return ModuleVectors.empty()
    centroid_ids = numpy.array([centroid.group_id for centroid in centroids])
    centroid_matrix = numpy.array(
        [centroid.centroid for centroid in centroids], dtype=numpy.float64
    )
    members = numpy.array(member_sets.member_group_ids)
    row = numpy.minimum(numpy.searchsorted(centroid_ids, members), len(centroid_ids) - 1)
    present = centroid_ids[row] == members
    # Rows kept per module version, found by a cumulative count over the members that have a centroid.
    kept_before = numpy.concatenate(([0], numpy.cumsum(present)))
    offsets = kept_before[member_sets.offsets]
    has_vector = numpy.diff(offsets) > 0
    vectors = trimmed_mean_units(centroid_matrix, row[present], offsets[numpy.r_[True, has_vector]])
    version_ids = numpy.array(member_sets.version_ids)[has_vector]
    return ModuleVectors(tuple(version_ids.tolist()), vectors)
