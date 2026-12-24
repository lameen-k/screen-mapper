import { EdgeLabelRenderer, type EdgeProps, useInternalNode } from "@xyflow/react";
import { memo, useState } from "react";
import { type EdgePath, curvedPath, routedPath, routeStillFits } from "@/logic/edge-path";
import { type Rect, TITLE_HEIGHT } from "@/logic/layout";
import { ChangeMark } from "../history/change-mark";
import type { FlowNode, GroupFlowEdge, ScreenFlowEdge } from "./build-graph";
import { useCanvasStore } from "./canvas-store";

function useRect(id: string, inset: number): Rect | undefined {
  const node = useInternalNode<FlowNode>(id);
  if (!node) return undefined;
  const { x, y } = node.internals.positionAbsolute;
  return { x, y: y + inset, width: node.width ?? 0, height: (node.height ?? 0) - inset };
}

/** Arrow between two screens. */
export const ConnectionEdge = memo(function ConnectionEdge({ id, source, target, data }: EdgeProps<ScreenFlowEdge>) {
  const from = useRect(source, TITLE_HEIGHT);
  const to = useRect(target, TITLE_HEIGHT);
  const step = useCanvasStore((state) => state.brightEdges?.get(id));
  const mark = useCanvasStore((state) => state.marks?.get(id));
  const [hovered, setHovered] = useState(false);
  if (!from || !to || !data) return null;

  const corner = (rect: Rect) => ({ x: rect.x, y: rect.y - TITLE_HEIGHT });
  const path = routeStillFits(data.route, corner(from), corner(to)) ? routedPath(data.route.points) : curvedPath(from, to);
  const bright = step !== undefined;
  return (
    <>
      <g
        className="screen-edge"
        data-kind={data.kind}
        data-bright={bright || undefined}
        data-mark={mark}
        data-crossing={data.crossesGroups || undefined}
        data-extra={data.extra || undefined}
        data-off={data.removed || undefined}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <Arrow path={path} />
        <path d={path.d} className="edge-hit react-flow__edge-interaction" />
      </g>
      {(data.trigger || step || mark) && (
        <EdgeLabelRenderer>
          <div
            className="edge-label"
            data-bright={bright || undefined}
            data-hovered={hovered || undefined}
            data-step={step ?? undefined}
            data-mark={mark}
            data-crossing={data.crossesGroups || undefined}
            data-extra={data.extra || undefined}
            style={{ transform: `translate(-50%, -50%) translate(${path.label.x}px, ${path.label.y}px)` }}
          >
            {step && <b>{step}</b>}
            {mark && <ChangeMark action={mark} />}
            <span>{data.trigger || "Continue"}</span>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

/** All connections from one group to another, shown when zoomed far out. */
export const GroupsEdge = memo(function GroupsEdge({ source, target, data }: EdgeProps<GroupFlowEdge>) {
  const from = useRect(source, 0);
  const to = useRect(target, 0);
  if (!from || !to || !data) return null;
  return (
    <g className="group-edge" style={{ "--weight": Math.min(3, 1 + data.count * 0.4) } as React.CSSProperties}>
      <Arrow path={curvedPath(from, to)} />
    </g>
  );
});

function Arrow({ path: { d, head } }: { path: EdgePath }) {
  return (
    <>
      <path d={d} className="edge-line" />
      <g transform={`translate(${head.x},${head.y}) rotate(${head.angle})`}>
        <path d="M-8,-4.5L0,0L-8,4.5Z" className="edge-head" />
      </g>
    </>
  );
}
