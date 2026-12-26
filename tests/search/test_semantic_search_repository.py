"""Opt-in PostgreSQL proofs for the packed exact read through the installed scan function and the
scoped stored-chunk read.
"""

from __future__ import annotations

import pytest
from sqlalchemy import Engine, func, select, update

from course_explorer.comparison import commands as comparison_commands
from course_explorer.comparison.commands import CourseComparisonReport
from course_explorer.constants import COURSE_EMBEDDING_DIMENSION
from course_explorer.curriculum_repository import CurriculumRepository
from course_explorer.db.models import Course, CourseEmbeddingSearchBlock
from course_explorer.db.session import session_scope
from course_explorer.embeddings.generation import embedding_configuration_sha256
from course_explorer.embeddings.read import TeachingEmbeddingRepository
from course_explorer.embeddings.search_blocks import CourseEmbeddingSearchRepository
from course_explorer.enums import (
    TeachingTextField,
    TeachingTextOrigin,
)
from course_explorer.instance import UNIVERSITIES
from course_explorer.search.repository import SemanticSearchRepository
from course_explorer.search.service import CourseSearchService
from tests.search._repository_support import (
    QUERY_VECTOR,
    FakeQueryProvider,
    _add_chunk,
    _seed_derived_and_obsolete,
    _seed_semantic_courses,
    embedding_settings,
    search_settings,
)

pytestmark = [
    pytest.mark.integration,
]

# A zero hub keeps centering an identity so the raw-cosine expectations below stay provable.
ZERO_HUB = (0.0,) * COURSE_EMBEDDING_DIMENSION


def _packed(factory) -> tuple[int, int]:
    """Build the packed search relation and return its group count and active group scope."""
    with session_scope(factory) as session:
        repository = CourseEmbeddingSearchRepository(session)
        group_count, _blocks = repository.replace_all(
            embedding_configuration_hash=embedding_configuration_sha256(embedding_settings()),
            hub=ZERO_HUB,
        )
        active_group_scope = repository.active_group_scope()
    return group_count, active_group_scope


def test_exact_cosine_uses_best_completed_compatible_chunk_without_cap(
    database: tuple[Engine, object],
) -> None:
    """Best chunk, threshold, lifecycle/config exclusion, inactive scope, and no cap all hold."""
    seeded = _seed_semantic_courses(database)
    _, factory = database
    with session_scope(factory) as session:
        _add_chunk(
            session,
            version_id=seeded["group_b_version"],
            source_hash="2" * 64,
            field=TeachingTextField.OUTCOMES,
            language="fi",
            chunk_index=1,
            text="outcomes b",
            cosine=0.85,
        )
        _add_chunk(
            session,
            version_id=seeded["group_b_version"],
            source_hash="2" * 64,
            field=TeachingTextField.NAME,
            language="fi",
            chunk_index=2,
            text="name b",
            cosine=0.49,
        )
    group_count, active_group_scope = _packed(factory)
    repository = SemanticSearchRepository(
        factory, group_count=group_count, active_group_scope=active_group_scope
    )

    scores = repository.search(
        QUERY_VECTOR,
        hub=ZERO_HUB,
        min_score=0.5,
        include_inactive=True,
    )
    by_group = {score.group_id: score for score in scores}
    assert set(by_group) == {"group-a", "group-b"}
    # The group score is the best matching chunk's 0.8. The seeded chunk average is 0.7.
    assert by_group["group-a"].score == pytest.approx(0.8)
    assert by_group["group-a"].source_version_id == "source-a"
    assert by_group["group-b"].score == pytest.approx(0.9)

    active_only = repository.search(
        QUERY_VECTOR,
        hub=ZERO_HUB,
        min_score=0.5,
        include_inactive=False,
    )
    assert {score.group_id for score in active_only} == {"group-a"}

    above_all = repository.search(
        QUERY_VECTOR,
        hub=ZERO_HUB,
        min_score=0.97,
        include_inactive=True,
    )
    assert above_all == ()

    # The scoped vector read returns only the requested current representatives' completed,
    # compatible chunks: the inactive group-b is retained while the incompatible group-c and
    # pending group-d rows are absent, and an empty request opens no session.
    curriculum = CurriculumRepository(factory, university=UNIVERSITIES["example"])
    represented = curriculum.list_represented_summaries()
    requested = tuple(
        record
        for record in represented
        if record.summary.group_id in {"group-a", "group-b", "group-c", "group-d"}
    )
    configuration_hash = embedding_configuration_sha256(embedding_settings())
    chunks = TeachingEmbeddingRepository(factory).get_chunks(
        requested, embedding_configuration_hash=configuration_hash
    )
    assert (
        TeachingEmbeddingRepository(factory).get_chunks(
            (), embedding_configuration_hash=configuration_hash
        )
        == ()
    )
    assert {
        (chunk.group_id, chunk.field, chunk.language, chunk.chunk_index) for chunk in chunks
    } == {
        ("group-a", TeachingTextField.CONTENT, "fi", 0),
        ("group-a", TeachingTextField.CONTENT, "en", 1),
        ("group-b", TeachingTextField.CONTENT, "en", 0),
        ("group-b", TeachingTextField.OUTCOMES, "fi", 1),
        ("group-b", TeachingTextField.NAME, "fi", 2),
    }
    a_fi = next(chunk for chunk in chunks if chunk.group_id == "group-a" and chunk.language == "fi")
    assert a_fi.character_count == len("chunk a0")
    assert a_fi.text_origin is TeachingTextOrigin.OFFICIAL
    assert len(a_fi.embedding) == COURSE_EMBEDDING_DIMENSION
    assert tuple(a_fi.embedding) == pytest.approx(
        (0.6, 0.8) + (0.0,) * (COURSE_EMBEDDING_DIMENSION - 2)
    )


def test_service_returns_current_summary_for_derived_only_match_and_ignores_obsolete_version(
    database: tuple[Engine, object], monkeypatch: pytest.MonkeyPatch
) -> None:
    """A derived-only English match returns the current official summary, never obsolete text."""
    _seed_derived_and_obsolete(database)
    _, factory = database
    provider = FakeQueryProvider()
    curriculum = CurriculumRepository(factory, university=UNIVERSITIES["example"])
    group_count, active_group_scope = _packed(factory)
    service = CourseSearchService(
        SemanticSearchRepository(
            factory, group_count=group_count, active_group_scope=active_group_scope
        ),
        provider,
        ZERO_HUB,
        search_settings(0.5),
    )
    represented = curriculum.list_represented_summaries()

    results = service.search_courses(
        "english text query",
        represented={record.summary.group_id: record for record in represented},
    )

    assert provider.calls == [("english text query",)]
    assert len(results) == 1
    result = results[0]
    assert result.course.group_id == "group-current"
    # The scored chunk is the current derived row at 0.6. The obsolete version's row holds 0.95.
    assert result.score == pytest.approx(0.6)
    assert result.course.code == "CUR.1"
    assert result.course.name_fi == "Nykyinen kurssi"
    assert result.course.name_en == "Nykyinen kurssi"  # exact official fallback, never derived text

    # The scoped read keeps only the current representative's own compatible chunk: both the
    # stale-source-hash cell on the current version and the obsolete version's chunk are absent.
    configuration_hash = embedding_configuration_sha256(embedding_settings())
    current = next(
        record
        for record in curriculum.list_represented_summaries()
        if record.summary.group_id == "group-current"
    )
    scoped = TeachingEmbeddingRepository(factory).get_chunks(
        (current,), embedding_configuration_hash=configuration_hash
    )
    assert [
        (chunk.field, chunk.language, chunk.chunk_index, chunk.text_origin) for chunk in scoped
    ] == [(TeachingTextField.CONTENT, "en", 0, TeachingTextOrigin.DERIVED)]
    assert [(chunk.source_version_id, chunk.representative_source_hash) for chunk in scoped] == [
        ("source-current", "1" * 64)
    ]

    # The real comparison command composes the shared resolver, the scoped read and the pure
    # meters/verdict owner over the test database. A self-comparison scores 100 where text exists.
    monkeypatch.setattr(comparison_commands, "load_search_settings", lambda: search_settings(0.5))
    monkeypatch.setattr(comparison_commands, "load_embedding_runtime_settings", embedding_settings)
    report = comparison_commands.run_course_comparison_command(
        "CUR.1",
        "group-current",
        hub=(0.0,) * 1024,
        outcomes_hub=(0.0,) * 1024,
    )

    assert report.course_a.group_id == "group-current"
    assert report.course_b.group_id == "group-current"
    assert report.course_a.code == "CUR.1"
    assert report.course_a.name_fi == "Nykyinen kurssi"
    assert report.course_a.name_en == "Nykyinen kurssi"
    assert report.uses_derived_text is True
    assert report.meters.content_similarity == pytest.approx(100.0)
    assert report.meters.learning_outcome_similarity is None
    assert report.meters.overall_relatedness == pytest.approx(100.0)
    assert report.meters.overlap.a_in_b == pytest.approx(100.0)
    assert report.meters.overlap.b_in_a == pytest.approx(100.0)
    assert report.verdict == "heavily_overlapping"
    assert CourseComparisonReport.model_validate_json(report.model_dump_json()) == report


def test_active_only_follows_stored_activity_before_and_after_the_packed_build(
    database: tuple[Engine, object],
) -> None:
    """Stored activity sets the active scope, and a later activity change reaches a service read."""
    _seed_semantic_courses(database)
    _, factory = database
    with session_scope(factory) as session:
        session.execute(update(Course).where(Course.group_id == "group-b").values(is_active=True))
        session.execute(update(Course).where(Course.group_id == "group-a").values(is_active=False))
    group_count, active_group_scope = _packed(factory)
    assert (group_count, active_group_scope) == (3, 2)
    with session_scope(factory) as session:
        assert (
            session.execute(
                select(func.count()).select_from(CourseEmbeddingSearchBlock)
            ).scalar_one()
            == 1
        )
    repository = SemanticSearchRepository(
        factory, group_count=group_count, active_group_scope=active_group_scope
    )
    active_only = repository.search(
        QUERY_VECTOR, hub=ZERO_HUB, min_score=0.5, include_inactive=False
    )
    assert [score.group_id for score in active_only] == ["group-b"]
    all_courses = repository.search(
        QUERY_VECTOR, hub=ZERO_HUB, min_score=0.5, include_inactive=True
    )
    by_group = {score.group_id: score.score for score in all_courses}
    assert set(by_group) == {"group-a", "group-b"}
    assert by_group["group-a"] == pytest.approx(0.8)
    assert by_group["group-b"] == pytest.approx(0.9)

    with session_scope(factory) as session:
        session.execute(update(Course).where(Course.group_id == "group-b").values(is_active=False))
        session.execute(update(Course).where(Course.group_id == "group-a").values(is_active=True))
        scope_after = CourseEmbeddingSearchRepository(session).active_group_scope()
    assert scope_after == 3
    curriculum = CurriculumRepository(factory, university=UNIVERSITIES["example"])
    represented = {
        record.summary.group_id: record
        for record in curriculum.list_represented_summaries()
        if record.summary.is_active
    }
    service = CourseSearchService(
        SemanticSearchRepository(factory, group_count=group_count, active_group_scope=scope_after),
        FakeQueryProvider(),
        ZERO_HUB,
        search_settings(0.5),
    )
    results = service.search_courses("query", represented=represented)
    assert [result.course.group_id for result in results] == ["group-a"]
