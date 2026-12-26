"""The one serving context every feature command adapter opens.

An adapter that reads the serving files and one database resolves the same settings, opens the same
serving artifact set, and projects the same lookup table. This owner holds that wiring once, so a
command adapter parses its arguments and makes its one command call, and the settings load, artifact
opening and projection build live beside each other.
"""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass

from sqlalchemy.orm import Session, sessionmaker

from course_explorer.config import (
    DatabaseSettings,
    EmbeddingRuntimeSettings,
    WebSettings,
    embedding_configuration_for_site,
    load_database_settings,
    load_normalization_settings,
    load_web_settings,
)
from course_explorer.curriculum_repository import CurriculumRepository
from course_explorer.db.session import database_context
from course_explorer.module_reads import ModuleReads, build_module_reads
from course_explorer.search.projection import LookupProjection, build_lookup_projection
from course_explorer.serving_artifacts import ServingArtifacts


@dataclass(frozen=True)
class CliServingContext:
    """One command's resolved settings, opened artifact set and its database session factory.

    ``embedding`` is ``None`` on a site with the embedding features off, and the opened artifact set
    holds no embedding read then. ``projection`` builds the lookup table on the open session factory,
    so a command receives one projection for its call. ``module_reads`` builds the module activity
    set and the build-year vector row selection from the opened artifacts and the supplied
    projection.
    """

    settings: DatabaseSettings
    web: WebSettings
    embedding: EmbeddingRuntimeSettings | None
    artifacts: ServingArtifacts
    session_factory: sessionmaker[Session]

    def projection(self) -> LookupProjection:
        """Return the lookup projection of this context's open database."""
        return build_lookup_projection(
            CurriculumRepository(self.session_factory, university=self.web.university),
            academic_year_start=load_normalization_settings().current_academic_year_start,
            display_fallback=self.web.university.display_fallback,
        )

    def module_reads(self, projection: LookupProjection) -> ModuleReads:
        """Return the module activity set and build-year row selection from the opened artifacts."""
        return build_module_reads(self.artifacts, projection)


@contextmanager
def open_cli_context() -> Iterator[CliServingContext]:
    """Open one command's serving context and dispose the engine it created on exit."""
    settings = load_database_settings()
    web = load_web_settings()
    embedding = embedding_configuration_for_site(web)
    artifacts = ServingArtifacts.open(settings, embedding=embedding)
    with database_context(settings) as factory:
        yield CliServingContext(
            settings=settings,
            web=web,
            embedding=embedding,
            artifacts=artifacts,
            session_factory=factory,
        )
