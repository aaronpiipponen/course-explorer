/** Drawing-size refusal while preserving the explicit route operation. */
import type { PrerequisiteGraphReport } from "../../../api/types";
import { GraphRefusal } from "./GraphRefusal";
import type { RouteSummary } from "./route";
import { RouteControl } from "./RouteControl";
import { RoutePanel } from "./RoutePanel";
import type { MinimumRouteSession } from "./useMinimumRoute";

/** Render the drawing-size refusal while keeping the route control available. */
export function RefusedGraph({
  report,
  route,
  summary,
  graphLoading,
}: {
  report: PrerequisiteGraphReport;
  route: MinimumRouteSession;
  summary: RouteSummary | null;
  graphLoading: boolean;
}) {
  return (
    <div className="graph-stage">
      <RouteControl
        route={route}
        disabled={graphLoading || route.calculating}
      />
      <GraphRefusal
        elementCount={report.drawing.element_count}
        elementLimit={report.drawing.limit}
      />
      <div className="route-frame">
        <div className="route-stack">
          <RoutePanel view={summary} route={route} />
        </div>
      </div>
    </div>
  );
}
