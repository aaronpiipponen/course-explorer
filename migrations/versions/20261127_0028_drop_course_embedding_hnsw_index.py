"""Drop the cosine HNSW index over course embedding vectors.

Revision ID: 20261127_0028
Revises: 20261127_0027

The index `ix_course_embedding_chunks_embedding_hnsw` is an HNSW index on
`course_embedding_chunks.embedding` with the vector cosine operator class. Course semantic search
scans the packed search blocks exactly, and the recommendation candidates come from one scan of the
stored course centroids, so no read asks the index. The downgrade recreates the index with the
cosine operator class and the parameters `m` 16 and `ef_construction` 64.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20261127_0028"
down_revision: str | Sequence[str] | None = "20261127_0027"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Drop the course embedding HNSW index."""
    op.drop_index(
        "ix_course_embedding_chunks_embedding_hnsw",
        table_name="course_embedding_chunks",
    )


def downgrade() -> None:
    """Recreate the course embedding HNSW index."""
    op.create_index(
        "ix_course_embedding_chunks_embedding_hnsw",
        "course_embedding_chunks",
        ["embedding"],
        unique=False,
        postgresql_using="hnsw",
        postgresql_ops={"embedding": "vector_cosine_ops"},
        postgresql_with={"m": 16, "ef_construction": 64},
    )
