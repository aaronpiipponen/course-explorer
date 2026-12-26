"""Build and read the packed exact semantic search relation of one serving artifact build.

The repository reads every completed configuration-compatible chunk vector once, assigns one dense
group number per canonical representative triple with active courses numbered first, and writes
128-vector blocks of hub-centered float32 payloads with their float64 squared norms and the one-row
build meta. The serving search read scans this relation through the database extension, and the
artifact opening reads the leading active group scope from the stored group table.
"""

from __future__ import annotations

from collections.abc import Sequence

import numpy
from pgvector.sqlalchemy import Vector
from sqlalchemy import bindparam, delete, func, insert, select
from sqlalchemy.orm import Session

from course_explorer.constants import COURSE_EMBEDDING_DIMENSION
from course_explorer.db.models import (
    Course,
    CourseEmbeddingChunk,
    CourseEmbeddingSearchBlock,
    CourseEmbeddingSearchGroup,
    CourseEmbeddingSearchMeta,
    CourseVersion,
)
from course_explorer.enums import CourseEmbeddingStatus

# Vectors in one packed search block, matching the block table's row bound.
BLOCK_SIZE = 128


class CourseEmbeddingSearchRepository:
    """Replace the packed search groups, blocks and meta row, and read the active group scope."""

    def __init__(self, session: Session) -> None:
        self._session = session

    def replace_all(
        self,
        *,
        embedding_configuration_hash: str,
        hub: Sequence[float],
    ) -> tuple[int, int]:
        """Replace every packed row and return the group count and the stored block count.

        The relation is cleared first, in the caller's transaction. An empty hub represents a
        dataset with no stored chunk vector, so it returns ``(0, 0)`` after the clearing and writes
        no group, block or meta row. The nonempty read keeps completed, non-null,
        exact-configuration rows. Every row belongs to one dense group number, and every group
        appears in the blocks. Active courses' groups hold the lowest group numbers, in one
        leading range. All blocks hold 128 vectors except the last.
        """
        self._session.execute(delete(CourseEmbeddingSearchBlock))
        self._session.execute(delete(CourseEmbeddingSearchGroup))
        self._session.execute(delete(CourseEmbeddingSearchMeta))
        if not hub:
            return 0, 0
        hub_parameter = bindparam(
            "hub_vector", value=list(hub), type_=Vector(COURSE_EMBEDDING_DIMENSION)
        )
        centred_embedding = CourseEmbeddingChunk.embedding - hub_parameter
        rows = self._session.execute(
            select(
                Course.group_id,
                CourseVersion.source_version_id,
                CourseEmbeddingChunk.representative_source_hash,
                Course.is_active,
                func.vector_send(centred_embedding).label("payload"),
                func.inner_product(centred_embedding, centred_embedding).label("squared_norm"),
            )
            .join(CourseVersion, CourseVersion.id == CourseEmbeddingChunk.course_version_id)
            .join(Course, Course.id == CourseVersion.course_id)
            .where(
                CourseEmbeddingChunk.status == CourseEmbeddingStatus.COMPLETED,
                CourseEmbeddingChunk.embedding.is_not(None),
                CourseEmbeddingChunk.embedding_configuration_hash == embedding_configuration_hash,
            )
            .order_by(
                Course.is_active.desc(),
                Course.group_id,
                CourseVersion.source_version_id,
                CourseEmbeddingChunk.representative_source_hash,
                CourseEmbeddingChunk.id,
            )
        ).all()
        identities = sorted(
            {
                (not is_active, group_id, source_version_id, representative_source_hash)
                for (
                    group_id,
                    source_version_id,
                    representative_source_hash,
                    is_active,
                    _payload,
                    _norm,
                ) in rows
            }
        )
        if not identities:
            raise ValueError("no completed compatible chunk vector exists for the search relation")
        group_numbers = {
            (group_id, source_version_id, representative_source_hash): number
            for number, (
                _inactive_rank,
                group_id,
                source_version_id,
                representative_source_hash,
            ) in enumerate(identities)
        }
        blocks: list[dict[str, object]] = []
        for start in range(0, len(rows), BLOCK_SIZE):
            batch = rows[start : start + BLOCK_SIZE]
            vectors = bytearray()
            groups: list[int] = []
            norms: list[float] = []
            for (
                group_id,
                source_version_id,
                representative_source_hash,
                _is_active,
                payload,
                squared_norm,
            ) in batch:
                number = group_numbers[(group_id, source_version_id, representative_source_hash)]
                vector = numpy.frombuffer(payload[4:], dtype=">f4")
                if vector.shape != (COURSE_EMBEDDING_DIMENSION,):
                    raise ValueError("stored chunk vector has an unexpected dimension")
                vectors += vector.astype("<f4").tobytes()
                groups.append(number)
                norms.append(float(squared_norm))
            blocks.append(
                {
                    "block_no": len(blocks),
                    "n": len(batch),
                    "groups": groups,
                    "norms": norms,
                    "vectors": bytes(vectors),
                }
            )
        self._session.execute(
            insert(CourseEmbeddingSearchGroup),
            [
                {
                    "group_no": number,
                    "group_id": group_id,
                    "source_version_id": source_version_id,
                    "representative_source_hash": representative_source_hash,
                }
                for number, (
                    _inactive_rank,
                    group_id,
                    source_version_id,
                    representative_source_hash,
                ) in enumerate(identities)
            ],
        )
        self._session.execute(insert(CourseEmbeddingSearchBlock), blocks)
        self._session.execute(
            insert(CourseEmbeddingSearchMeta),
            [{"one_row": True, "group_count": len(identities)}],
        )
        return len(identities), len(blocks)

    def active_group_scope(self) -> int:
        """Return one plus the largest group number of an active course, or zero without one.

        The build numbers active courses' groups before inactive ones, so every active group lies
        below the returned scope. The read computes the maximum in one aggregate over the group
        table joined to ``courses`` on ``group_id``.
        """
        largest = self._session.execute(
            select(func.max(CourseEmbeddingSearchGroup.group_no))
            .join(Course, Course.group_id == CourseEmbeddingSearchGroup.group_id)
            .where(Course.is_active)
        ).scalar_one()
        return 0 if largest is None else int(largest) + 1
