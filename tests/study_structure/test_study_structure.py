"""Contracts for the official structure-of-studies projection."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from pathlib import Path

import pytest

from course_explorer.curriculum import (
    CatalogueCurriculumPeriod,
    CatalogueModule,
    CatalogueModuleLookup,
    CourseSummary,
)
from course_explorer.enums import ModuleRuleType, ModuleType
from course_explorer.instance import UNIVERSITIES
from course_explorer.module_reads import build_module_reads
from course_explorer.search.projection import build_lookup_projection
from course_explorer.serving_artifacts import ServingArtifacts
from course_explorer.study_structure.fragments import StudyFragmentStore
from course_explorer.study_structure.members import module_member_group_ids
from course_explorer.study_structure.service import (
    StudyStructureModule,
    StudyStructureRootUnavailable,
    StudyStructureRule,
    StudyStructureService,
)
from tests.prerequisite._graph_support import (
    catalogue_module,
    course_summary,
    module_rule,
    module_version,
)
from tests.support import FakeCurriculum

YEAR = 2026


class _InMemoryStructureRead:
    """`CurriculumStructureRead` over supplied official DTOs."""

    def __init__(
        self, modules: tuple[CatalogueModule, ...], summaries: tuple[CourseSummary, ...]
    ) -> None:
        self._modules = tuple(sorted(modules, key=lambda module: module.group_id))
        self._summaries = {summary.group_id: summary for summary in summaries}
        self.module_calls: list[tuple[str, ...]] = []
        self.summary_calls: list[tuple[str, ...]] = []

    def get_modules(self, group_ids) -> tuple[CatalogueModule, ...]:
        """Return only the requested supplied modules, in canonical group order."""
        wanted = set(group_ids)
        self.module_calls.append(tuple(sorted(wanted)))
        return tuple(module for module in self._modules if module.group_id in wanted)

    def get_course_summaries(self, group_ids) -> tuple[CourseSummary, ...]:
        """Return only the requested supplied summaries, in canonical group order."""
        self.summary_calls.append(tuple(sorted(set(group_ids))))
        return tuple(
            self._summaries[group_id]
            for group_id in sorted(set(group_ids))
            if group_id in self._summaries
        )


def _lookup(*modules: CatalogueModule) -> tuple[CatalogueModuleLookup, ...]:
    """Build one lookup projection beside each full module, sharing its version identities."""
    return tuple(
        CatalogueModuleLookup(group_id=module.group_id, versions=module.versions)
        for module in modules
    )


def _read_one(
    service: StudyStructureService,
    root_group_id: str,
    *,
    module_versions: dict[str, str] | None = None,
) -> StudyStructureModule:
    """Return one root projected by the service's batch read."""
    return service.read_many((root_group_id,), module_versions=module_versions).roots[0]


def _periods(selection: str) -> tuple[CatalogueCurriculumPeriod, ...]:
    """Exact-year membership for the default case, membership-free for the validity case."""
    if selection == "exact_year":
        return (CatalogueCurriculumPeriod(id="period-2026", academic_year_start=YEAR),)
    return ()


def _validity(selection: str) -> dict[str, date]:
    """Membership-free validity bounds for the fallback selection case."""
    if selection == "validity":
        return {"validity_start": date(2026, 1, 1)}
    return {}


def _study_rule() -> object:
    return module_rule(
        ModuleRuleType.COURSE_UNIT_RULE,
        local_id="study-course",
        referenced_group_id="course-group-inactive",
    )


def _degree_rule() -> object:
    return module_rule(
        ModuleRuleType.COMPOSITE_RULE,
        local_id="degree-root",
        all_mandatory=True,
        children=(
            module_rule(
                ModuleRuleType.COURSE_UNIT_RULE,
                local_id="mandatory-course",
                referenced_group_id="course-group-a",
            ),
            module_rule(
                ModuleRuleType.MODULE_RULE,
                sibling_position=1,
                local_id="nested-study",
                referenced_group_id="module-group-study",
            ),
            module_rule(
                ModuleRuleType.COMPOSITE_RULE,
                sibling_position=2,
                local_id="choice",
                require_min=1,
                require_max=2,
                children=(
                    module_rule(
                        ModuleRuleType.COURSE_UNIT_RULE,
                        local_id="choice-a",
                        referenced_group_id="course-group-b",
                    ),
                    module_rule(
                        ModuleRuleType.COURSE_UNIT_RULE,
                        sibling_position=1,
                        local_id="choice-b",
                        referenced_group_id="course-group-b",
                    ),
                ),
            ),
            module_rule(
                ModuleRuleType.CREDITS_RULE,
                sibling_position=3,
                local_id="credits",
                credits_min="5",
                credits_max="10",
                children=(
                    module_rule(
                        ModuleRuleType.COURSE_UNIT_COUNT_RULE,
                        local_id="count",
                        count_min=1,
                        count_max=2,
                        children=(
                            module_rule(
                                ModuleRuleType.COURSE_UNIT_RULE,
                                local_id="count-course",
                                referenced_group_id="course-group-c",
                            ),
                        ),
                    ),
                ),
            ),
            module_rule(
                ModuleRuleType.ANY_COURSE_UNIT_RULE,
                sibling_position=4,
                local_id="any-course",
            ),
            module_rule(
                ModuleRuleType.ANY_MODULE_RULE,
                sibling_position=5,
                local_id="any-module",
            ),
        ),
    ).model_copy(update={"description": {"fi": "Tutkintorakenne", "en": "Degree structure"}})


def _standard_read(selection: str) -> _InMemoryStructureRead:
    degree_version = module_version(
        "module-group-degree-v1",
        rule=_degree_rule(),
        module_type=ModuleType.DEGREE_PROGRAMME,
        curriculum_periods=_periods(selection),
        **_validity(selection),
    ).model_copy(update={"target_credits_min": Decimal("180")})
    modules = (
        catalogue_module("module-group-degree", (degree_version,)),
        catalogue_module(
            "module-group-study",
            (
                module_version(
                    "module-group-study-v1",
                    rule=_study_rule(),
                    curriculum_periods=_periods(selection),
                    **_validity(selection),
                ),
            ),
        ),
    )
    summaries = (
        course_summary("course-group-a"),
        course_summary("course-group-b"),
        course_summary("course-group-c"),
        course_summary("course-group-inactive", is_active=False),
    )
    return _InMemoryStructureRead(modules, summaries)


def _assert_inherited(projected: StudyStructureRule, source: object) -> None:
    """Assert every official AST field except children carries through the projection."""
    for key, value in source.model_dump(exclude={"children", "description"}).items():
        assert projected.model_dump()[key] == value


def _assert_projection_matches(source: object, projected: StudyStructureRule) -> None:
    """Assert the whole projected subtree keeps the source fields and child order exactly."""
    _assert_inherited(projected, source)
    assert len(projected.children) == len(source.children)
    for source_child, projected_child in zip(source.children, projected.children, strict=True):
        _assert_projection_matches(source_child, projected_child)


def _assert_full_structure(selection: str) -> None:
    read = _standard_read(selection)
    service = StudyStructureService(read, academic_year_start=YEAR)
    batch = service.read_many(("module-group-degree", "module-group-study"))
    degree, study_root = batch.roots
    root = degree
    assert batch.unavailable_root_group_ids == ()
    assert study_root.module.group_id == "module-group-study"
    assert study_root.rule.course is not None
    assert study_root.rule.course.group_id == "course-group-inactive"
    # Both roots share one reachable-module read and one summary map, so no root reads an identity
    # the prefetch already loaded.
    assert read.module_calls == [("module-group-degree", "module-group-study")]
    assert read.summary_calls == [
        (
            "course-group-a",
            "course-group-b",
            "course-group-c",
            "course-group-inactive",
        )
    ]
    assert _read_one(service, "module-group-study") == study_root

    assert root.module.group_id == "module-group-degree"
    assert root.module.source_version_id == "module-group-degree-v1"
    assert root.module.module_type is ModuleType.DEGREE_PROGRAMME
    assert root.module.code is None
    assert root.module.name_en == "Module module-group-degree-v1"
    assert (root.target_credits_min, root.target_credits_max) == (Decimal("180"), None)
    assert (root.module.credits_min, root.module.credits_max) == (Decimal("180"), None)
    assert root.rule.node_type is ModuleRuleType.COMPOSITE_RULE
    assert root.rule.all_mandatory is True
    assert root.rule.local_id == "degree-root"
    assert root.rule.description is None
    assert "description" not in root.rule.model_dump()
    assert "description" not in root.rule.model_dump_json()
    assert len(root.rule.children) == 6
    _assert_projection_matches(_degree_rule(), root.rule)

    mandatory, nested, choice, credits, any_course, any_module = root.rule.children
    assert mandatory.node_type is ModuleRuleType.COURSE_UNIT_RULE
    assert mandatory.course == course_summary("course-group-a")
    assert mandatory.children == ()

    assert nested.node_type is ModuleRuleType.MODULE_RULE
    assert nested.local_id == "nested-study"
    assert nested.referenced_group_id == "module-group-study"
    assert nested.module is not None
    study = nested.module
    assert module_member_group_ids(root) == (
        "course-group-a",
        "course-group-b",
        "course-group-c",
        "course-group-inactive",
    )
    assert module_member_group_ids(study) == ("course-group-inactive",)
    assert batch.member_group_ids == {
        "module-group-degree": (
            "course-group-a",
            "course-group-b",
            "course-group-c",
            "course-group-inactive",
        ),
        "module-group-study": ("course-group-inactive",),
    }
    assert study.module.group_id == "module-group-study"
    assert study.module.module_type is ModuleType.STUDY_MODULE
    assert study.rule.node_type is ModuleRuleType.COURSE_UNIT_RULE
    assert study.rule.course is not None
    assert study.rule.course.group_id == "course-group-inactive"
    assert study.rule.course.is_active is False
    _assert_projection_matches(_study_rule(), study.rule)

    assert choice.node_type is ModuleRuleType.COMPOSITE_RULE
    assert (choice.require_min, choice.require_max) == (1, 2)
    assert [child.course.group_id for child in choice.children] == [
        "course-group-b",
        "course-group-b",
    ]
    assert choice.children[0].local_id != choice.children[1].local_id

    assert credits.node_type is ModuleRuleType.CREDITS_RULE
    assert (credits.credits_min, credits.credits_max) == (Decimal("5"), Decimal("10"))
    count = credits.children[0]
    assert count.node_type is ModuleRuleType.COURSE_UNIT_COUNT_RULE
    assert (count.count_min, count.count_max) == (1, 2)
    assert count.children[0].course == course_summary("course-group-c")

    assert any_course.node_type is ModuleRuleType.ANY_COURSE_UNIT_RULE
    assert any_module.node_type is ModuleRuleType.ANY_MODULE_RULE
    for unrestricted in (any_course, any_module):
        assert unrestricted.course is None
        assert unrestricted.module is None
        assert unrestricted.unresolved is None


def _assert_nested_missing_course() -> None:
    rule = module_rule(
        ModuleRuleType.COMPOSITE_RULE,
        all_mandatory=True,
        children=(
            module_rule(ModuleRuleType.COURSE_UNIT_RULE, referenced_group_id="course-group-absent"),
            module_rule(
                ModuleRuleType.COURSE_UNIT_RULE,
                sibling_position=1,
                referenced_group_id="course-group-a",
            ),
        ),
    )
    modules = (
        catalogue_module(
            "module-group-root",
            (
                module_version(
                    "module-group-root-v1",
                    rule=rule,
                    curriculum_periods=_periods("exact_year"),
                ),
            ),
        ),
    )
    service = StudyStructureService(
        _InMemoryStructureRead(modules, (course_summary("course-group-a"),)),
        academic_year_start=YEAR,
    )
    root = _read_one(service, "module-group-root")
    missing, present = root.rule.children
    assert missing.course is None
    assert missing.unresolved == "course_not_represented"
    assert missing.referenced_group_id == "course-group-absent"
    assert present.course == course_summary("course-group-a")
    assert present.unresolved is None


def _assert_nested_missing_module() -> None:
    rule = module_rule(ModuleRuleType.MODULE_RULE, referenced_group_id="module-group-absent")
    modules = (
        catalogue_module(
            "module-group-root",
            (
                module_version(
                    "module-group-root-v1",
                    rule=rule,
                    curriculum_periods=_periods("exact_year"),
                ),
            ),
        ),
    )
    root = _read_one(
        StudyStructureService(_InMemoryStructureRead(modules, ()), academic_year_start=YEAR),
        "module-group-root",
    )
    assert root.rule.module is None
    assert root.rule.unresolved == "module_not_found"


def _assert_ambiguous_nested_year() -> None:
    rule = module_rule(ModuleRuleType.MODULE_RULE, referenced_group_id="module-group-ambiguous")
    ambiguous = catalogue_module(
        "module-group-ambiguous",
        (
            module_version(
                "module-group-ambiguous-v1",
                rule=module_rule(ModuleRuleType.ANY_MODULE_RULE),
                curriculum_periods=_periods("exact_year"),
            ),
            module_version(
                "module-group-ambiguous-v2",
                rule=module_rule(ModuleRuleType.ANY_MODULE_RULE),
                curriculum_periods=_periods("exact_year"),
            ),
        ),
    )
    root_module = catalogue_module(
        "module-group-root",
        (
            module_version(
                "module-group-root-v1", rule=rule, curriculum_periods=_periods("exact_year")
            ),
        ),
    )
    root = _read_one(
        StudyStructureService(
            _InMemoryStructureRead((root_module, ambiguous), ()), academic_year_start=YEAR
        ),
        "module-group-root",
    )
    assert root.rule.module is None
    assert root.rule.unresolved == "ambiguous_version"


def _assert_ancestor_cycle() -> None:
    root_rule = module_rule(ModuleRuleType.MODULE_RULE, referenced_group_id="module-group-study")
    study_rule = module_rule(ModuleRuleType.MODULE_RULE, referenced_group_id="module-group-root")
    modules = (
        catalogue_module(
            "module-group-root",
            (
                module_version(
                    "module-group-root-v1",
                    rule=root_rule,
                    curriculum_periods=_periods("exact_year"),
                ),
            ),
        ),
        catalogue_module(
            "module-group-study",
            (
                module_version(
                    "module-group-study-v1",
                    rule=study_rule,
                    curriculum_periods=_periods("exact_year"),
                ),
            ),
        ),
    )
    root = _read_one(
        StudyStructureService(_InMemoryStructureRead(modules, ()), academic_year_start=YEAR),
        "module-group-root",
    )
    study = root.rule.module
    assert study is not None
    assert study.module.group_id == "module-group-study"
    assert study.rule.module is None
    assert study.rule.unresolved == "module_cycle"


def _assert_unknown_root(tmp_path: Path) -> None:
    service = StudyStructureService(_InMemoryStructureRead((), ()), academic_year_start=YEAR)
    with pytest.raises(StudyStructureRootUnavailable):
        service.read_many(("module-group-absent",))
    batch = service.read_many(("module-group-absent",), allow_unavailable=True)
    assert (batch.roots, batch.unavailable_root_group_ids) == ((), ("module-group-absent",))
    path = tmp_path / "unknown-root-fragments.bin"
    _ = StudyFragmentStore.build(
        lambda year: StudyStructureService(
            _InMemoryStructureRead((), ()),
            academic_year_start=year,
            current_academic_year_start=YEAR,
        ),
        (CatalogueModuleLookup(group_id="module-group-absent", versions=()),),
        dataset_key="key",
        academic_year_start=YEAR,
        path=path,
    )
    fragment_read = _InMemoryStructureRead((), ())
    fragment = StudyStructureService(fragment_read, academic_year_start=YEAR).read_many(
        ("module-group-absent",),
        allow_unavailable=True,
        fragment_store=StudyFragmentStore.open(path, dataset_key="key", academic_year_start=YEAR),
    )
    assert fragment.unavailable_root_group_ids == ("module-group-absent",)
    assert fragment_read.module_calls == []


def _assert_ambiguous_root(tmp_path: Path) -> None:
    module = catalogue_module(
        "module-group-root",
        (
            module_version(
                "module-group-root-v1",
                rule=module_rule(ModuleRuleType.ANY_MODULE_RULE),
                curriculum_periods=_periods("exact_year"),
            ),
            module_version(
                "module-group-root-v2",
                rule=module_rule(ModuleRuleType.ANY_MODULE_RULE),
                curriculum_periods=_periods("exact_year"),
            ),
        ),
    )
    service = StudyStructureService(_InMemoryStructureRead((module,), ()), academic_year_start=YEAR)
    batch = service.read_many(("module-group-root",), allow_unavailable=True)
    # A root that needs an explicit version is neither projected nor reported unavailable.
    assert batch.roots == ()
    assert batch.unavailable_root_group_ids == ()
    assert batch.version_selection_required == ("module-group-root",)
    path = tmp_path / "ambiguous-root-fragments.bin"
    _ = StudyFragmentStore.build(
        lambda year: StudyStructureService(
            _InMemoryStructureRead((module,), ()),
            academic_year_start=year,
            current_academic_year_start=YEAR,
        ),
        _lookup(module),
        dataset_key="key",
        academic_year_start=YEAR,
        path=path,
    )
    fragment_read = _InMemoryStructureRead((module,), ())
    fragment = StudyStructureService(fragment_read, academic_year_start=YEAR).read_many(
        ("module-group-root",),
        allow_unavailable=True,
        fragment_store=StudyFragmentStore.open(path, dataset_key="key", academic_year_start=YEAR),
    )
    assert fragment.version_selection_required == ("module-group-root",)
    assert fragment_read.module_calls == []


@pytest.mark.parametrize(
    "scenario",
    [
        "exact_year",
        "validity",
        "nested_missing_course",
        "nested_missing_module",
        "ambiguous_year",
        "ancestor_cycle",
        "unknown_root",
        "ambiguous_root",
    ],
)
def test_structure_preserves_official_containers_rules_and_courses(scenario: str, tmp_path) -> None:
    """Structure carries every official container, rule kind and reference, typed."""
    if scenario in {"exact_year", "validity"}:
        _assert_full_structure(scenario)
    elif scenario == "nested_missing_course":
        _assert_nested_missing_course()
    elif scenario == "nested_missing_module":
        _assert_nested_missing_module()
    elif scenario == "ambiguous_year":
        _assert_ambiguous_nested_year()
    elif scenario == "ancestor_cycle":
        _assert_ancestor_cycle()
    elif scenario == "unknown_root":
        _assert_unknown_root(tmp_path)
    else:
        _assert_ambiguous_root(tmp_path)


def test_explicit_versions_resolve_root_and_nested_structure(tmp_path: Path) -> None:
    """One explicit selection per group picks that exact root and nested version content."""
    nested_rule = module_rule(ModuleRuleType.MODULE_RULE, referenced_group_id="module-group-nested")
    root_rule = module_rule(
        ModuleRuleType.COMPOSITE_RULE,
        all_mandatory=True,
        children=(
            module_rule(
                ModuleRuleType.COURSE_UNIT_RULE,
                referenced_group_id="course-group-root",
            ),
            nested_rule,
        ),
    )
    modules = (
        catalogue_module(
            "module-group-root",
            (
                module_version(
                    "root-v1",
                    rule=root_rule,
                    curriculum_periods=_periods("exact_year"),
                ),
                module_version(
                    "root-v2",
                    rule=root_rule,
                    curriculum_periods=_periods("exact_year"),
                ),
            ),
        ),
        catalogue_module(
            "module-group-nested",
            (
                module_version(
                    "nested-v1",
                    rule=module_rule(
                        ModuleRuleType.COURSE_UNIT_RULE,
                        referenced_group_id="course-group-nested-v1",
                    ),
                    curriculum_periods=_periods("exact_year"),
                ),
                module_version(
                    "nested-v2",
                    rule=module_rule(
                        ModuleRuleType.COURSE_UNIT_RULE,
                        referenced_group_id="course-group-nested-v2",
                    ),
                    curriculum_periods=_periods("exact_year"),
                ),
            ),
        ),
    )
    read = _InMemoryStructureRead(
        modules,
        (
            course_summary("course-group-root"),
            course_summary("course-group-nested-v1"),
            course_summary("course-group-nested-v2"),
        ),
    )
    service = StudyStructureService(read, academic_year_start=YEAR)

    batch = service.read_many(
        ("module-group-root",),
        module_versions={"module-group-root": "root-v2", "module-group-nested": "nested-v2"},
    )
    root = batch.roots[0]
    assert batch.member_group_ids == {
        "module-group-root": ("course-group-nested-v2", "course-group-root"),
    }

    assert root.module.source_version_id == "root-v2"
    nested = root.rule.children[1].module
    assert nested is not None
    assert nested.module.source_version_id == "nested-v2"
    assert nested.rule.course is not None
    assert nested.rule.course.group_id == "course-group-nested-v2"

    fragment_module = catalogue_module(
        "module-group-fragment",
        (
            module_version(
                "fragment-v1",
                rule=module_rule(
                    ModuleRuleType.COURSE_UNIT_RULE,
                    referenced_group_id="course-group-root",
                ),
                curriculum_periods=_periods("exact_year"),
            ),
        ),
    )
    fragment_summaries = (course_summary("course-group-root"),)
    path = tmp_path / "version-fragments.bin"
    _ = StudyFragmentStore.build(
        lambda year: StudyStructureService(
            _InMemoryStructureRead((fragment_module,), fragment_summaries),
            academic_year_start=year,
            current_academic_year_start=YEAR,
        ),
        _lookup(fragment_module),
        dataset_key="key",
        academic_year_start=YEAR,
        path=path,
    )
    store = StudyFragmentStore.open(path, dataset_key="key", academic_year_start=YEAR)
    fragment_read = _InMemoryStructureRead((fragment_module,), fragment_summaries)
    fragment = StudyStructureService(fragment_read, academic_year_start=YEAR).read_many(
        ("module-group-fragment",),
        allow_unavailable=True,
        fragment_store=store,
    )
    assert tuple(root.module.group_id for root in fragment.roots) == ("module-group-fragment",)
    assert fragment.member_group_ids == {"module-group-fragment": ("course-group-root",)}
    assert fragment_read.module_calls == [] and fragment_read.summary_calls == []

    bypass_read = _InMemoryStructureRead((fragment_module,), fragment_summaries)
    bypass = StudyStructureService(bypass_read, academic_year_start=YEAR).read_many(
        ("module-group-fragment",),
        allow_unavailable=True,
        module_versions={"module-group-fragment": "fragment-v1"},
        fragment_store=store,
    )
    assert tuple(root.module.group_id for root in bypass.roots) == ("module-group-fragment",)
    assert bypass_read.module_calls == []

    # A selection for a group outside the requested roots is authoritative for that nested module,
    # which only the service applies.
    nested_read = _InMemoryStructureRead((fragment_module,), fragment_summaries)
    nested = StudyStructureService(nested_read, academic_year_start=YEAR).read_many(
        ("module-group-fragment",),
        allow_unavailable=True,
        module_versions={"module-group-nested": "nested-v1"},
        fragment_store=store,
    )
    assert tuple(root.module.group_id for root in nested.roots) == ("module-group-fragment",)
    assert nested_read.module_calls

    # A period-membership historical root version resolves its unselected nested modules at the same
    # year as the fragment build, including when another selection sends the read to the live service.
    period_2025 = (CatalogueCurriculumPeriod(id="period-2025", academic_year_start=YEAR - 1),)
    historical_rule = module_rule(
        ModuleRuleType.COMPOSITE_RULE,
        all_mandatory=True,
        children=(
            module_rule(
                ModuleRuleType.MODULE_RULE,
                referenced_group_id="module-group-timed",
            ),
        ),
    )
    historical = catalogue_module(
        "module-group-historical",
        (
            module_version(
                "historical-v2025",
                rule=historical_rule,
                curriculum_periods=period_2025,
            ),
            module_version(
                "historical-v2026",
                rule=historical_rule,
                curriculum_periods=_periods("exact_year"),
            ),
        ),
    )
    timed = catalogue_module(
        "module-group-timed",
        (
            module_version(
                "timed-v2025",
                rule=module_rule(
                    ModuleRuleType.COURSE_UNIT_RULE,
                    referenced_group_id="course-group-timed-2025",
                ),
                curriculum_periods=period_2025,
            ),
            module_version(
                "timed-v2026",
                rule=module_rule(
                    ModuleRuleType.COURSE_UNIT_RULE,
                    referenced_group_id="course-group-timed-2026",
                ),
                curriculum_periods=_periods("exact_year"),
            ),
        ),
    )
    other = catalogue_module(
        "module-group-other",
        (
            module_version(
                "other-v1",
                rule=None,
                curriculum_periods=_periods("exact_year"),
            ),
        ),
    )
    historical_modules = (historical, timed, other)
    historical_summaries = (
        course_summary("course-group-timed-2025"),
        course_summary("course-group-timed-2026"),
    )
    historical_path = tmp_path / "historical-fragments.bin"
    _ = StudyFragmentStore.build(
        lambda year: StudyStructureService(
            _InMemoryStructureRead(historical_modules, historical_summaries),
            academic_year_start=year,
            current_academic_year_start=YEAR,
        ),
        _lookup(*historical_modules),
        dataset_key="key",
        academic_year_start=YEAR,
        path=historical_path,
    )
    historical_store = StudyFragmentStore.open(
        historical_path, dataset_key="key", academic_year_start=YEAR
    )
    historical_fragment = StudyStructureService(
        _InMemoryStructureRead((), ()), academic_year_start=YEAR
    ).read_many(
        ("module-group-historical",),
        allow_unavailable=True,
        module_versions={"module-group-historical": "historical-v2025"},
        fragment_store=historical_store,
    )
    historical_nested = historical_fragment.roots[0].rule.children[0].module
    assert historical_nested is not None
    assert historical_nested.module.source_version_id == "timed-v2025"

    historical_read = _InMemoryStructureRead(historical_modules, historical_summaries)
    historical_live = StudyStructureService(historical_read, academic_year_start=YEAR).read_many(
        ("module-group-historical",),
        allow_unavailable=True,
        module_versions={
            "module-group-historical": "historical-v2025",
            "module-group-other": "other-v1",
        },
        fragment_store=historical_store,
    )
    live_nested = historical_live.roots[0].rule.children[0].module
    assert live_nested is not None
    assert live_nested.module.source_version_id == "timed-v2025"
    assert historical_read.module_calls


def test_explicit_selection_accepts_any_stored_version() -> None:
    """An explicit selection accepts any stored version of the group and refuses one it does not store."""
    earlier = (CatalogueCurriculumPeriod(id="period-2025", academic_year_start=YEAR - 1),)
    module = catalogue_module(
        "module-group-root",
        (
            module_version(
                "root-v1",
                rule=module_rule(ModuleRuleType.ANY_MODULE_RULE),
                curriculum_periods=_periods("exact_year"),
            ),
            module_version(
                "root-v0",
                rule=module_rule(ModuleRuleType.ANY_MODULE_RULE),
                curriculum_periods=earlier,
            ),
            module_version(
                "root-v2",
                rule=None,
                curriculum_periods=_periods("exact_year"),
            ),
        ),
    )
    service = StudyStructureService(_InMemoryStructureRead((module,), ()), academic_year_start=YEAR)

    older = service.read_many(
        ("module-group-root",), module_versions={"module-group-root": "root-v0"}
    )
    assert [root.module.source_version_id for root in older.roots] == ["root-v0"]

    with pytest.raises(ValueError):
        service.read_many(
            ("module-group-root",),
            allow_unavailable=True,
            module_versions={"module-group-root": "foreign-v1"},
        )

    ruleless = service.read_many(
        ("module-group-root",),
        allow_unavailable=True,
        module_versions={"module-group-root": "root-v2"},
    )
    assert ruleless.roots == ()
    assert ruleless.unavailable_root_group_ids == ("module-group-root",)


def test_fragment_build_projects_each_version_at_its_own_year(tmp_path: Path) -> None:
    """Each version is projected at its own year, and the store answers each stored version."""
    older = (CatalogueCurriculumPeriod(id="period-2025", academic_year_start=YEAR - 1),)
    current = (CatalogueCurriculumPeriod(id="period-2026", academic_year_start=YEAR),)
    changing = catalogue_module(
        "module-group-changing",
        (
            module_version(
                "changing-2025",
                rule=module_rule(
                    ModuleRuleType.COURSE_UNIT_RULE, referenced_group_id="course-group-old"
                ),
                curriculum_periods=older,
            ),
            module_version(
                "changing-2026",
                rule=module_rule(
                    ModuleRuleType.COURSE_UNIT_RULE, referenced_group_id="course-group-new"
                ),
                curriculum_periods=current,
            ),
        ),
    )
    undated = catalogue_module(
        "module-group-undated",
        (
            module_version(
                "undated-v1",
                rule=module_rule(
                    ModuleRuleType.COURSE_UNIT_RULE, referenced_group_id="course-group-free"
                ),
            ),
            # Its validity ended before every year of the catalogue, so it holds no year.
            module_version(
                "undated-ended",
                rule=module_rule(
                    ModuleRuleType.COURSE_UNIT_RULE, referenced_group_id="course-group-free"
                ),
                validity_end=date(YEAR - 5, 7, 31),
            ),
        ),
    )
    ambiguous = catalogue_module(
        "module-group-ambiguous",
        (
            module_version(
                "ambiguous-a",
                rule=module_rule(
                    ModuleRuleType.COURSE_UNIT_RULE, referenced_group_id="course-group-a"
                ),
                curriculum_periods=current,
            ),
            module_version(
                "ambiguous-b",
                rule=module_rule(
                    ModuleRuleType.COURSE_UNIT_RULE, referenced_group_id="course-group-b"
                ),
                curriculum_periods=current,
            ),
        ),
    )
    modules = (changing, undated, ambiguous)
    summaries = tuple(
        course_summary(group)
        for group in (
            "course-group-old",
            "course-group-new",
            "course-group-free",
            "course-group-a",
            "course-group-b",
        )
    )
    path = tmp_path / "each-version-fragments.bin"
    report, member_sets = StudyFragmentStore.build(
        lambda year: StudyStructureService(
            _InMemoryStructureRead(modules, summaries),
            academic_year_start=year,
            current_academic_year_start=YEAR,
        ),
        _lookup(*modules),
        dataset_key="key",
        academic_year_start=YEAR,
        path=path,
    )

    assert member_sets.version_ids == (
        "changing-2025",
        "changing-2026",
        "undated-v1",
        "ambiguous-a",
        "ambiguous-b",
    )
    members = {
        version_id: member_sets.member_group_ids[
            member_sets.offsets[position] : member_sets.offsets[position + 1]
        ]
        for position, version_id in enumerate(member_sets.version_ids)
    }
    assert members == {
        "changing-2025": ("course-group-old",),
        "changing-2026": ("course-group-new",),
        "undated-v1": ("course-group-free",),
        "ambiguous-a": ("course-group-a",),
        "ambiguous-b": ("course-group-b",),
    }
    assert report.roots == 3
    assert report.versions == 5
    assert report.projectable == 2
    assert report.selection_required == 1
    assert report.unavailable == 0
    assert report.largest_member_set == 1

    store = StudyFragmentStore.open(path, dataset_key="key", academic_year_start=YEAR)
    projection = build_lookup_projection(
        FakeCurriculum((), summaries_by_activity={None: ()}, module_lookup=_lookup(*modules)),
        academic_year_start=YEAR,
        display_fallback=UNIVERSITIES["example"].display_fallback,
    )
    # No course is active here, so the activity set is every version the store holds, and the
    # version without a year raises nothing.
    reads = build_module_reads(
        ServingArtifacts(root=tmp_path, study_fragments=store, embeddings=None), projection
    )
    assert reads.inactive_only_versions == set(member_sets.version_ids)

    read = _InMemoryStructureRead(modules, summaries)
    service = StudyStructureService(read, academic_year_start=YEAR)

    # A read with no selection answers the build year's version.
    current_read = service.read_many(
        ("module-group-changing",), allow_unavailable=True, fragment_store=store
    )
    assert tuple(root.module.source_version_id for root in current_read.roots) == ("changing-2026",)
    assert current_read.member_group_ids == {"module-group-changing": ("course-group-new",)}
    assert read.module_calls == []

    # An explicit older version is answered from the store with its own members.
    older_read = service.read_many(
        ("module-group-changing",),
        allow_unavailable=True,
        module_versions={"module-group-changing": "changing-2025"},
        fragment_store=store,
    )
    assert tuple(root.module.source_version_id for root in older_read.roots) == ("changing-2025",)
    assert older_read.member_group_ids == {"module-group-changing": ("course-group-old",)}
    assert read.module_calls == []

    # The two-version-in-one-year group needs a selection, and each version answers when selected.
    assert store.read(
        ("module-group-ambiguous",), allow_unavailable=True, module_versions=None
    ).version_selection_required == ("module-group-ambiguous",)
    for version_id, member in (
        ("ambiguous-a", "course-group-a"),
        ("ambiguous-b", "course-group-b"),
    ):
        selected = store.read(
            ("module-group-ambiguous",),
            allow_unavailable=True,
            module_versions={"module-group-ambiguous": version_id},
        )
        assert tuple(root.module.source_version_id for root in selected.roots) == (version_id,)
        assert selected.member_group_ids == {"module-group-ambiguous": (member,)}

    # A selection for a group outside the requested roots needs the service.
    assert (
        store.read(
            ("module-group-changing",),
            allow_unavailable=True,
            module_versions={"module-group-nested": "nested-v1"},
        )
        is None
    )


def test_module_without_current_version_prefers_the_earliest_later_version() -> None:
    """A module outside the current year falls back to the earliest later version."""
    earlier = (CatalogueCurriculumPeriod(id="period-2025", academic_year_start=YEAR - 1),)
    later = (CatalogueCurriculumPeriod(id="period-2027", academic_year_start=YEAR + 1),)
    module = catalogue_module(
        "module-group-root",
        (
            module_version(
                "root-v0",
                rule=module_rule(ModuleRuleType.ANY_MODULE_RULE),
                curriculum_periods=earlier,
            ),
            module_version(
                "root-v2",
                rule=module_rule(ModuleRuleType.ANY_MODULE_RULE),
                curriculum_periods=later,
            ),
        ),
    )
    service = StudyStructureService(_InMemoryStructureRead((module,), ()), academic_year_start=YEAR)

    root = service.read_many(("module-group-root",)).roots[0]

    assert root.module.source_version_id == "root-v2"
