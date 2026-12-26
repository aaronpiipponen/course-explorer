"""The fixed API routes, the graph measurement marker and the request-model defaults of serving.

The front router, the request record and the classifier read the route set from here. The
`SearchRequest` and `ModuleSearchRequest` models read the `include_inactive` default, and the
`NextCoursesRequest`, `PrerequisitesCoveredRequest`, `RecommendationsRequest` and
`RecommendedModulesRequest` models read the `active_only` default. The classifier reads both
defaults. The prerequisite graph route and the front router read the graph marker.
"""

from __future__ import annotations

from enum import StrEnum

# The request-model defaults of the two flags the classifier prices. A search or module-search
# request that omits `include_inactive` reads inactive courses, and a next-courses,
# prerequisites-covered, recommendation or recommended-modules request that omits `active_only`
# reads active courses only.
INCLUDE_INACTIVE_DEFAULT = True
ACTIVE_ONLY_DEFAULT = True

# The response header that the prerequisite graph route sets to `1` when the request's target names
# its root, so the front router records the elapsed graph cost of that request.
MEASURE_GRAPH_HEADER = "x-course-explorer-graph-measured"

# The four shell documents the frontend serves and the request record labels. The mapping owns both
# the fixed shell paths and the built file each one serves.
SHELL_DOCUMENTS = {
    "/": "index.html",
    "/docs": "documents/docs/home.html",
    "/feedback": "documents/feedback.html",
    "/scan": "documents/scan.html",
}
SHELL_ROUTES = tuple(SHELL_DOCUMENTS)

# The one route prefix that serves a documentation page's own document, and the two discovery
# documents. The request record labels every page document with one fixed label.
DOCS_PAGE_ROUTE_PREFIX = "/docs/"
DISCOVERY_ROUTES = ("/robots.txt", "/sitemap.xml")


class Route(StrEnum):
    """The fixed POST paths of the read-only API."""

    SEARCH = "/api/search"
    MODULE_SEARCH = "/api/module-search"
    CATALOGUE = "/api/catalogue"
    CATALOGUE_FILTERS = "/api/catalogue/filters"
    PLAN_KEYS = "/api/plan-keys"
    COMPARISON = "/api/comparison"
    PREREQUISITES = "/api/prerequisites"
    PREREQUISITES_COVERED = "/api/prerequisites-covered"
    NEXT_COURSES = "/api/next-courses"
    RECOMMENDATIONS = "/api/recommendations"
    RECOMMENDED_MODULES = "/api/recommended-modules"
    STUDY_STRUCTURE = "/api/study-structure"
    COURSE_SUMMARIES = "/api/course-summaries"
    FEATURES = "/api/features"


def route_of(path: str) -> Route | None:
    """Return the fixed route whose path matches exactly, or ``None``."""
    try:
        return Route(path)
    except ValueError:
        return None
