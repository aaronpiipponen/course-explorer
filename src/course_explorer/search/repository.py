"""Exact-cosine read over the packed course embedding search relation.

This is the sole search reader for the packing extension. It calls the installed scan function once
with the hub-centered query and the build's group scope, joins the returned group numbers to their
canonical representative identities, applies the threshold, and returns every qualifying version
ordered by canonical group and version.
"""

from __future__ import annotations

from collections.abc import Sequence

from pgvector.sqlalchemy import Vector
from sqlalchemy import bindparam, text
from sqlalchemy.orm import Session, sessionmaker

from course_explorer.constants import COURSE_EMBEDDING_DIMENSION
from course_explorer.embeddings.hub import subtract_hub
from course_explorer.search.service import SemanticCourseScore


class SemanticSearchRepository:
    """Read exact packed best-chunk cosine scores through the installed scan function."""

    def __init__(
        self,
        factory: sessionmaker[Session],
        *,
        group_count: int,
        active_group_scope: int,
    ) -> None:
        self._factory = factory
        self._group_count = group_count
        self._active_group_scope = active_group_scope

    def search(
        self,
        query_embedding: Sequence[float],
        *,
        hub: Sequence[float],
        min_score: float,
        include_inactive: bool,
    ) -> tuple[SemanticCourseScore, ...]:
        """Return every exact-version best-chunk score at or above the threshold, unfiltered by rank.

        With ``include_inactive`` the scan scope covers every packed group. Without it, the scope is
        the active group scope read when the artifacts opened. A scope of zero returns no score
        before the hub subtraction, the SQL binding and the packed scan. A negative scope is
        unsupported.
        """
        scope = self._group_count if include_inactive else self._active_group_scope
        if scope == 0:
            return ()
        query_parameter = bindparam(
            "centred_query",
            value=list(subtract_hub(query_embedding, hub)),
            type_=Vector(COURSE_EMBEDDING_DIMENSION),
        )
        statement = text(
            """
            SELECT g.group_id, g.source_version_id, g.representative_source_hash, s.score
            FROM course_embedding_search_scan(
                'course_embedding_search_blocks'::regclass,
                :centred_query,
                inner_product(CAST(:centred_query AS vector), CAST(:centred_query AS vector)),
                :group_scope
            ) AS s
            JOIN course_embedding_search_groups AS g ON g.group_no = s.group_no
            WHERE s.score >= :min_score
            ORDER BY g.group_id, g.source_version_id
            """
        ).bindparams(query_parameter)
        with self._factory() as session:
            rows = tuple(
                session.execute(
                    statement,
                    {
                        "min_score": min_score,
                        "group_scope": scope,
                    },
                )
            )
        return tuple(
            SemanticCourseScore(
                group_id=group_id,
                source_version_id=source_version_id,
                representative_source_hash=representative_source_hash,
                score=float(score),
            )
            for group_id, source_version_id, representative_source_hash, score in rows
        )
