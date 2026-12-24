import { Handle, type NodeProps, Position } from "@xyflow/react";
import { type CSSProperties, memo } from "react";
import type { GroupFlowNode } from "./build-graph";

/** Tinted area behind a group. Zoomed far out it turns into a card with the name and count. */
export const GroupNode = memo(function GroupNode({ data, width = 0 }: NodeProps<GroupFlowNode>) {
  // Largest size at which the name still fits on one line.
  const fit = `${Math.floor((width - 60) / Math.max(5, data.name.length * 0.6))}px`;
  const count = `${data.screenCount} ${data.screenCount === 1 ? "screen" : "screens"}`;
  return (
    <div className="group-node" style={{ "--group": data.color, "--fit": fit } as CSSProperties}>
      <div className="group-label">
        {data.name}
        <small>{data.screenCount}</small>
      </div>
      <div className="group-card">
        <div>
          <strong>{data.name}</strong>
          <span>{count}</span>
          {data.attention > 0 && <span className="text-warning">{data.attention} to check</span>}
        </div>
      </div>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  );
});
