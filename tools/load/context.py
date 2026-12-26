"""Read the measurement dataset's pool identities, displayed names, codes, study roots and academic year.

The workload holds the pool as course identities and module identities. This module resolves the
code and the displayed English or Finnish name of every pool course and module, each module's
stored course list and selected version from the built study fragment file, the dataset's module
roots, and the configured academic year that selects the explicit study version. A pool identity
with no catalogue row, a module with no title or no member course, or a course with neither a
displayed name nor a code fails the measurement.
"""

from __future__ import annotations

import struct
from pathlib import Path

import psycopg

from course_explorer.config import (
    DatabaseSettings,
    NormalizationSettings,
    load_normalization_settings,
)
from course_explorer.study_structure.commands import run_study_structures_command
from course_explorer.study_structure.fragments import (
    FORMAT_VERSION,
    MAGIC,
    StudyFragmentStore,
)

_STUDY_ROOT_LIMIT = 20
_STUDY_ROOTS_WITH_UNAVAILABLE_AVAILABLE = 18
_STUDY_ROOTS_WITH_UNAVAILABLE_UNAVAILABLE = 2


def connect(environment: dict[str, str]) -> psycopg.Connection:
    """Open one connection to the disposable measurement database. Every query here only reads."""
    return psycopg.connect(
        host=environment["POSTGRES_HOST"],
        port=int(environment["POSTGRES_PORT"]),
        dbname=environment["POSTGRES_DB"],
        user=environment["POSTGRES_USER"],
        password=environment["POSTGRES_PASSWORD"],
        connect_timeout=10,
        autocommit=True,
    )


def _academic_year_start(environment: dict[str, str]) -> int:
    """Return the validated academic-year start that selects the explicit study version.

    ``NormalizationSettings`` requires the instance key and an activity window as well, so those
    come from this process's own settings and ``CURRENT_ACADEMIC_YEAR`` comes from
    ``environment``.
    """
    local = load_normalization_settings()
    return NormalizationSettings(
        INSTANCE_KEY=local.instance_key,
        CURRENT_ACADEMIC_YEAR=environment["CURRENT_ACADEMIC_YEAR"],
        ACTIVE_ACADEMIC_YEAR_WINDOW=local.active_academic_year_window,
    ).current_academic_year_start


def _database_settings(environment: dict[str, str]) -> DatabaseSettings:
    """Build the measurement database settings from the supplied environment values."""
    return DatabaseSettings(**environment)


def find_fragment_file(
    checkout: Path,
    admin_state_root: str,
    database: str,
) -> Path:
    """Return the one current study fragment file of one database in a stack checkout."""
    admin_path = Path(admin_state_root)
    if admin_path.is_absolute() or ".." in admin_path.parts:
        raise ValueError("the admin state root must stay inside the disposable checkout")
    root = Path(checkout).resolve() / admin_path / "serving" / f"db-{database}"
    matches = list(root.glob("*/current/study-fragments.bin"))
    if len(matches) != 1:
        raise RuntimeError(
            f"expected one study fragment file under {root}, found {[str(path) for path in matches]}"
        )
    return matches[0]


def fragment_header(path: Path) -> tuple[str, int]:
    """Return one study fragment file's dataset key and build academic year from its header."""
    with path.open("rb") as stream:
        raw = stream.read(4096)
    if len(raw) < 20 or raw[: len(MAGIC)] != MAGIC:
        raise RuntimeError(f"the fragment file {path} holds no valid header")
    version, year = struct.unpack_from("<Ii", raw, len(MAGIC))
    if version != FORMAT_VERSION:
        raise RuntimeError(f"the fragment file {path} holds format version {version}")
    (length,) = struct.unpack_from("<I", raw, len(MAGIC) + 8)
    return raw[len(MAGIC) + 12 : len(MAGIC) + 12 + length].decode(), year


def _module_context(
    environment: dict[str, str],
    module_ids: list[str],
    academic_year: int,
    checkout: Path,
    admin_state_root: str,
) -> dict[str, dict]:
    """Return each pool module's code, titles, version and served member courses."""
    fragment_path = find_fragment_file(
        checkout,
        admin_state_root,
        environment["POSTGRES_DB"],
    )
    dataset_key, fragment_year = fragment_header(fragment_path)
    fragment_store = StudyFragmentStore.open(
        fragment_path,
        dataset_key=dataset_key,
        academic_year_start=fragment_year,
    )
    report = run_study_structures_command(
        module_ids,
        allow_unavailable=True,
        fragment_store=fragment_store,
        database_settings=_database_settings(environment),
        academic_year_start=academic_year,
    )
    roots = {root.module.group_id: root for root in report.roots}
    missing = [group_id for group_id in module_ids if group_id not in roots]
    if missing:
        raise RuntimeError(
            f"the workload module_pool is not projectable in the measurement dataset: {missing}"
        )
    modules: dict[str, dict] = {}
    for group_id in module_ids:
        module = roots[group_id].module
        courses = list(report.member_group_ids.get(group_id, ()))
        if not (module.name_en or module.name_fi):
            raise RuntimeError(f"the pool module {group_id} has no title")
        if not courses:
            raise RuntimeError(f"the pool module {group_id} has no course")
        modules[group_id] = {
            "code": module.code,
            "title_en": module.name_en,
            "title_fi": module.name_fi,
            "version": module.source_version_id,
            "courses": courses,
        }
    return modules


def build_context(
    environment: dict[str, str],
    workload: dict,
    *,
    checkout: Path,
    admin_state_root: str,
) -> dict:
    """Return the pool names and codes, module context, study roots and dataset schema.

    The two name values are the pool version's exact English and Finnish official name cells, read
    in that order by the measurement consumers. Each module entry carries its code, both displayed
    names, its selected version identity and its member course identities from the checkout's
    built study fragment file under the admin state root.
    """
    database = environment["POSTGRES_DB"]
    if not database.endswith("_test"):
        raise ValueError("the payload context database name must end with _test")
    pool = list(workload["pool"])
    academic_year = _academic_year_start(environment)
    with connect(environment) as connection, connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT DISTINCT ON (c.group_id) c.group_id, cv.code, cv.id
            FROM courses c
            JOIN course_versions cv ON cv.course_id = c.id
            WHERE c.group_id = ANY(%s)
            ORDER BY c.group_id, cv.created_at DESC, cv.id
            """,
            (pool,),
        )
        rows = cursor.fetchall()
        cursor.execute(
            """
            SELECT course_version_id, language, text
            FROM official_course_texts
            WHERE course_version_id = ANY(%s) AND field = 'name'
              AND language IN ('en', 'fi')
            """,
            ([row[2] for row in rows],),
        )
        name_cells: dict[object, dict[str, str]] = {}
        for version_id, language, text in cursor.fetchall():
            if text.strip():
                name_cells.setdefault(version_id, {})[language] = text
        cursor.execute(
            """
            SELECT DISTINCT m.group_id
            FROM modules m
            JOIN module_versions mv ON mv.module_id = m.id
            JOIN module_version_curriculum_periods p ON p.module_version_id = mv.id
            ORDER BY m.group_id
            """
        )
        available = [row[0] for row in cursor.fetchall()]
        roots = available[:_STUDY_ROOT_LIMIT]
        cursor.execute("SELECT DISTINCT group_id FROM modules ORDER BY group_id")
        all_roots = [row[0] for row in cursor.fetchall()]
        available_set = set(available)
        unavailable = [group_id for group_id in all_roots if group_id not in available_set]
        if len(unavailable) < 2:
            raise RuntimeError(
                "the measurement dataset holds fewer than two unavailable module roots"
            )
        cursor.execute(
            """
            SELECT m.group_id, mv.source_version_id
            FROM modules m
            JOIN module_versions mv ON mv.module_id = m.id
            JOIN module_version_curriculum_periods p ON p.module_version_id = mv.id
            JOIN curriculum_periods cp ON cp.id = p.curriculum_period_id
            WHERE cp.academic_year_start = %s
            ORDER BY m.group_id, mv.created_at DESC, mv.id
            LIMIT 1
            """,
            (academic_year,),
        )
        explicit = cursor.fetchone()
        if explicit is None:
            raise RuntimeError(
                "the measurement dataset holds no module version for the current year"
            )
        cursor.execute("SELECT version_num FROM alembic_version")
        schema = cursor.fetchone()[0]
    by_id = {
        group_id: {
            "code": code,
            "title_en": name_cells.get(version_id, {}).get("en"),
            "title_fi": name_cells.get(version_id, {}).get("fi"),
        }
        for group_id, code, version_id in rows
    }
    missing = [group_id for group_id in pool if group_id not in by_id]
    if missing:
        raise RuntimeError(f"the workload pool is not in the measurement dataset: {missing}")
    without_title = [
        group_id
        for group_id, values in by_id.items()
        if not (values["title_en"] or values["title_fi"] or values["code"])
    ]
    if without_title:
        raise RuntimeError(f"the pool courses have no query text: {without_title}")
    if not roots:
        raise RuntimeError("the measurement dataset holds no module roots")
    module_ids = list(workload["module_pool"])
    modules = _module_context(
        environment,
        module_ids,
        academic_year,
        checkout,
        admin_state_root,
    )
    return {
        "dataset": {
            "name": environment["POSTGRES_DB"],
            "schema": schema,
            "course_count": _course_count(environment),
        },
        "pool": by_id,
        "modules": modules,
        "study_roots": roots,
        "study_roots_with_unavailable": (
            available[:_STUDY_ROOTS_WITH_UNAVAILABLE_AVAILABLE]
            + unavailable[:_STUDY_ROOTS_WITH_UNAVAILABLE_UNAVAILABLE]
        ),
        "study_explicit_version": {"group_id": explicit[0], "version": explicit[1]},
    }


def _course_count(environment: dict[str, str]) -> int:
    """Return the measurement dataset's canonical course count."""
    with connect(environment) as connection, connection.cursor() as cursor:
        cursor.execute("SELECT count(*) FROM courses")
        return int(cursor.fetchone()[0])
