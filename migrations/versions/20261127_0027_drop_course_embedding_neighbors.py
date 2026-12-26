"""Drop the derived course embedding neighbor table.

Revision ID: 20261127_0027
Revises: 20261109_0026

The table `course_embedding_neighbors` holds the nearest descriptive-chunk targets of every query
chunk. No read uses it: the recommendation candidates come from one scan of the stored course
centroids. The downgrade recreates the table empty, with the key on the two chunk ids, the score
check and the two cascading chunk references.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import UUID

revision: str = "20261127_0027"
down_revision: str | Sequence[str] | None = "20261109_0026"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Drop the derived neighbor table."""
    op.drop_table("course_embedding_neighbors")


def downgrade() -> None:
    """Recreate the derived neighbor table empty."""
    op.create_table(
        "course_embedding_neighbors",
        sa.Column("query_chunk_id", UUID(as_uuid=True), nullable=False),
        sa.Column("target_chunk_id", UUID(as_uuid=True), nullable=False),
        sa.Column("score", sa.Double(), nullable=False),
        sa.CheckConstraint(
            "score >= -1 AND score <= 1",
            name="ck_course_embedding_neighbors_score_cosine_range",
        ),
        sa.ForeignKeyConstraint(
            ["query_chunk_id"],
            ["course_embedding_chunks.id"],
            name="fk_course_embedding_neighbors_query_chunk",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["target_chunk_id"],
            ["course_embedding_chunks.id"],
            name="fk_course_embedding_neighbors_target_chunk",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint(
            "query_chunk_id", "target_chunk_id", name="pk_course_embedding_neighbors"
        ),
    )
