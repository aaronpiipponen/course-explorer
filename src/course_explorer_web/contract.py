"""The one list of served routes with the models the browser reads or posts, and the schema built from it.

The browser's request and report types are generated from this list. A report served with an
envelope is described together with the envelope's keys, so a key an envelope declares reaches the
schema without an edit here.
"""

from __future__ import annotations

import json
import subprocess
from dataclasses import dataclass
from pathlib import Path

from pydantic import BaseModel, create_model
from pydantic.json_schema import GenerateJsonSchema, JsonSchemaMode, models_json_schema
from pydantic_core import core_schema

from course_explorer.comparison.commands import CourseComparisonReport
from course_explorer.next_courses.commands import NextCoursesReport
from course_explorer.prerequisite.commands import PrerequisiteGraphReport
from course_explorer.recommendations.commands import RecommendationsReport
from course_explorer.recommendations.module_commands import RecommendedModulesReport
from course_explorer.search.lookup_commands import CatalogueReport, CourseSummariesReport
from course_explorer.search.module_search import ModuleSearchReport
from course_explorer.search.prerequisite_coverage import PrerequisitesCoveredReport
from course_explorer.search.unified import UnifiedSearchReport
from course_explorer.serving_artifacts import DatasetEnvelope
from course_explorer.study_structure.commands import StudyStructuresReport
from course_explorer_web.feedback_intake import (
    FEEDBACK_DEFINITION_PATH,
    FEEDBACK_SUBMISSION_PATH,
)
from course_explorer_web.reports import PrerequisiteEnvelope
from course_explorer_web.routes.catalogue import (
    CatalogueFiltersReport,
    CatalogueRequest,
    PlanKeysReport,
)
from course_explorer_web.routes.comparison import ComparisonRequest
from course_explorer_web.routes.course_summaries import CourseSummariesRequest
from course_explorer_web.routes.features import FeaturesRequest, WebFeaturesReport
from course_explorer_web.routes.feedback import (
    FeedbackAcknowledgment,
    FeedbackFormReport,
    FeedbackSubmissionRequest,
)
from course_explorer_web.routes.module_search import ModuleSearchRequest
from course_explorer_web.routes.next_courses import NextCoursesRequest
from course_explorer_web.routes.prerequisite_inputs import PrerequisiteGraphRequest
from course_explorer_web.routes.prerequisites_covered import PrerequisitesCoveredRequest
from course_explorer_web.routes.recommendations import RecommendationsRequest
from course_explorer_web.routes.recommended_modules import RecommendedModulesRequest
from course_explorer_web.routes.search import SearchRequest
from course_explorer_web.routes.study_structure import StudyStructureRequest

GENERATED_FILE = Path("web/src/api/generated.ts")
CONVERTER = Path("tools/schema-to-ts.mjs")


@dataclass(frozen=True)
class ContractRoute:
    """One served route: its method, path, request model, report model and report envelope."""

    method: str
    path: str
    request: type[BaseModel] | None
    report: type[BaseModel]
    envelope: type[DatasetEnvelope] | None


CONTRACT: tuple[ContractRoute, ...] = (
    ContractRoute("POST", "/api/search", SearchRequest, UnifiedSearchReport, DatasetEnvelope),
    ContractRoute(
        "POST", "/api/module-search", ModuleSearchRequest, ModuleSearchReport, DatasetEnvelope
    ),
    ContractRoute("POST", "/api/catalogue", CatalogueRequest, CatalogueReport, DatasetEnvelope),
    ContractRoute(
        "POST",
        "/api/catalogue/filters",
        CatalogueRequest,
        CatalogueFiltersReport,
        DatasetEnvelope,
    ),
    ContractRoute("POST", "/api/plan-keys", CatalogueRequest, PlanKeysReport, DatasetEnvelope),
    ContractRoute(
        "POST", "/api/comparison", ComparisonRequest, CourseComparisonReport, DatasetEnvelope
    ),
    ContractRoute(
        "POST",
        "/api/prerequisites",
        PrerequisiteGraphRequest,
        PrerequisiteGraphReport,
        PrerequisiteEnvelope,
    ),
    ContractRoute(
        "POST",
        "/api/prerequisites-covered",
        PrerequisitesCoveredRequest,
        PrerequisitesCoveredReport,
        DatasetEnvelope,
    ),
    ContractRoute(
        "POST", "/api/next-courses", NextCoursesRequest, NextCoursesReport, DatasetEnvelope
    ),
    ContractRoute(
        "POST",
        "/api/recommendations",
        RecommendationsRequest,
        RecommendationsReport,
        DatasetEnvelope,
    ),
    ContractRoute(
        "POST",
        "/api/recommended-modules",
        RecommendedModulesRequest,
        RecommendedModulesReport,
        DatasetEnvelope,
    ),
    ContractRoute(
        "POST",
        "/api/study-structure",
        StudyStructureRequest,
        StudyStructuresReport,
        DatasetEnvelope,
    ),
    ContractRoute(
        "POST",
        "/api/course-summaries",
        CourseSummariesRequest,
        CourseSummariesReport,
        DatasetEnvelope,
    ),
    ContractRoute("POST", "/api/features", FeaturesRequest, WebFeaturesReport, None),
    ContractRoute(
        "POST", FEEDBACK_SUBMISSION_PATH, FeedbackSubmissionRequest, FeedbackAcknowledgment, None
    ),
    ContractRoute("GET", FEEDBACK_DEFINITION_PATH, None, FeedbackFormReport, None),
)


def _served_report(route: ContractRoute) -> type[BaseModel]:
    """Return the report model together with the envelope keys the route appends to it."""
    if route.envelope is None:
        return route.report
    return create_model(route.report.__name__, __base__=(route.report, route.envelope))


class _ServedSchema(GenerateJsonSchema):
    """Schema generation that requires every serialized field.

    Every served report is written with its defaulted fields included, so a field with a default is
    always present in the JSON the browser reads. A request keeps its defaulted fields optional.
    """

    def field_is_required(
        self,
        field: core_schema.ModelField | core_schema.DataclassField | core_schema.TypedDictField,
        total: bool,
    ) -> bool:
        """Return true for every field the serializer writes and defer for request models."""
        if self.mode == "serialization":
            return field.get("serialization_exclude_if") is None
        return super().field_is_required(field, total)


def contract_schema() -> dict:
    """Return one JSON Schema whose definitions hold every model the contract names."""
    models: list[tuple[type[BaseModel], JsonSchemaMode]] = []
    for route in CONTRACT:
        if route.request is not None:
            models.append((route.request, "validation"))
        models.append((_served_report(route), "serialization"))
    _, schema = models_json_schema(models, schema_generator=_ServedSchema)
    return schema


def generate_web_types(root: Path, *, check: bool) -> bool:
    """Write the generated browser types under the root, or with ``check`` compare them.

    Returns whether the committed file matches the generated text. Writing always returns true.
    """
    completed = subprocess.run(
        ["node", str(CONVERTER)],
        input=json.dumps(contract_schema()),
        capture_output=True,
        text=True,
        cwd=root / "web",
    )
    if completed.returncode != 0:
        raise RuntimeError(f"schema conversion failed: {completed.stderr}")
    target = root / GENERATED_FILE
    if check:
        return target.exists() and target.read_text(encoding="utf-8") == completed.stdout
    target.write_text(completed.stdout, encoding="utf-8")
    return True
