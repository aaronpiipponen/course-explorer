"""Serialize one web command report with its envelope keys."""

from __future__ import annotations

from fastapi import Response
from pydantic import BaseModel

from course_explorer.serving_artifacts import DatasetEnvelope, append_envelope


class PrerequisiteEnvelope(DatasetEnvelope):
    """The envelope of the prerequisite graph report: the identity and the web-only graph policy."""

    max_compact_nodes: int
    assumed_course_credits: str


def dataset_report_response(report: BaseModel, envelope: DatasetEnvelope) -> Response:
    """Serialize a report in JSON mode with its envelope keys appended.

    The report is serialized once and the envelope is spliced onto the object, so no second dump of
    the report is built. Only the report's declared fields and the envelope's keys leave the server.
    """
    content = append_envelope(report.model_dump_json().encode(), envelope)
    return Response(content=content, media_type="application/json")
