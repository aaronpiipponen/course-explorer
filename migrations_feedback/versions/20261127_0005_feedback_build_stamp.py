"""Add the package version and served dataset identity a submission was admitted under."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261127_feedback_0005"
down_revision: str | Sequence[str] | None = "20261103_feedback_0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Add two nullable text columns, so a stored row without a stamp stays readable."""
    op.add_column(
        "feedback_submissions",
        sa.Column("package_version", sa.Text(), nullable=True),
    )
    op.add_column(
        "feedback_submissions",
        sa.Column("dataset_identity", sa.Text(), nullable=True),
    )


def downgrade() -> None:
    """Refuse the destructive rollback of retained build stamps."""
    raise RuntimeError("the build stamps are retained; restore a dump instead")
