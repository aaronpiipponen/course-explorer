/** Logical or unresolved requirement node: one label that fills its layout box. */
import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { GraphNodeData } from "./CourseNode";

/** Render one logical or unresolved node in the prerequisite drawing. */
export function ConnectorNode({ data }: NodeProps & { data: GraphNodeData }) {
  return (
    <div className="graph-connector-node" inert={data.interactionDisabled}>
      <Handle type="target" position={Position.Top} />
      <div
        className={`graph-connector${data.subtype === "unresolved" ? " warn" : ""}`}
        title={data.subtitle || data.title}
      >
        <span>{data.label ?? data.title}</span>
      </div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}
