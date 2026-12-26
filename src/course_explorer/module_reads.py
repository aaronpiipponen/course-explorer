"""Build the module activity set and build-year module-vector row selection for one artifact set.

The supervisor and the CLI serving context call ``build_module_reads`` over the same opened
artifact set and lookup projection.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy

from course_explorer.recommendations.module_commands import build_year_module_rows
from course_explorer.search.projection import LookupProjection
from course_explorer.serving_artifacts import ServingArtifacts
from course_explorer.study_structure.activity import inactive_module_versions


@dataclass(frozen=True)
class ModuleReads:
    """The module activity set and build-year vector row selection.

    ``inactive_only_versions`` holds every module version whose stored members exist and are all
    inactive. ``build_year_rows`` holds the stored module-vector row positions whose versions hold
    the build year, and is an empty int32 array on a site with the embedding features off.
    """

    inactive_only_versions: frozenset[str]
    build_year_rows: numpy.ndarray


def build_module_reads(artifacts: ServingArtifacts, projection: LookupProjection) -> ModuleReads:
    """Build the module activity set and build-year row selection.

    The active group map and module rows come from ``projection``, and the members and stored
    module vectors come from ``artifacts``. A version that holds no academic year has no fragment,
    so its members are unknown and it stays outside the activity set.
    """
    inactive = inactive_module_versions(
        artifacts.study_fragments,
        projection.active_by_group_id,
        (
            row.summary.source_version_id
            for row in projection.module_index.rows
            if row.academic_years
        ),
    )
    embeddings = artifacts.embeddings
    if embeddings is None:
        rows = numpy.empty(0, dtype=numpy.int32)
    else:
        rows = build_year_module_rows(embeddings.shared_store, projection)
    return ModuleReads(inactive_only_versions=inactive, build_year_rows=rows)
