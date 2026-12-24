import { Handle, type NodeProps, Position } from "@xyflow/react";
import { ArrowUpRight, ImageOff, type LucideIcon, PanelBottom, PanelTop, Play, RectangleEllipsis } from "lucide-react";
import { memo, useState } from "react";
import type { ScreenKind } from "@/api/types";
import { screenKinds } from "@/lib/labels";
import { shotUrl } from "@/logic/shots";
import type { ScreenFlowNode } from "./build-graph";
import { useCanvasStore } from "./canvas-store";

const kindIcons: Partial<Record<ScreenKind, LucideIcon>> = {
  tab: RectangleEllipsis,
  modal: PanelTop,
  sheet: PanelBottom,
  external: ArrowUpRight,
};

export const ScreenNode = memo(function ScreenNode({ id, data }: NodeProps<ScreenFlowNode>) {
  const selected = useCanvasStore((state) => state.selectedId === id);
  const bright = useCanvasStore((state) => state.brightScreens?.has(id) ?? false);
  const sharp = useCanvasStore((state) => state.sharpScreens.has(id));
  const KindIcon = kindIcons[data.kind];
  return (
    <div
      className="screen-node"
      data-selected={selected || undefined}
      data-bright={bright || undefined}
      data-off={data.removed || data.hidden || undefined}
    >
      <div className="screen-title">
        {data.isEntry && <Play className="fill-current text-primary" aria-label="Entry screen" />}
        {KindIcon && (
          <i title={data.kind === "tab" ? "Tab: every other tab leads here" : screenKinds[data.kind]} data-kind={data.kind}>
            <KindIcon aria-label={screenKinds[data.kind]} />
          </i>
        )}
        <span>{data.title}</span>
      </div>
      <div className="screen-frame" style={{ height: data.frameHeight, borderRadius: data.radius }}>
        {data.shotId ? <Screenshot key={data.shotHash} id={data.shotId} hash={data.shotHash} sharp={sharp} /> : <Placeholder />}
        <div className="screen-badges">
          {data.removed && <span className="bg-destructive">Removed</span>}
          {data.hidden && <span className="bg-neutral-600">Hidden here</span>}
          {data.outdated && <span className="bg-amber-600">Outdated</span>}
        </div>
      </div>
      <Handle type="target" position={Position.Left} className="connect-target" isConnectableStart={false} />
      <Handle
        type="source"
        position={Position.Right}
        className="connect-source"
        title="Drag to another screen to connect them"
      />
    </div>
  );
});

/** Small image first; the full one fades in over it when zoomed in close. */
function Screenshot({ id, hash, sharp }: { id: string; hash: string; sharp: boolean }) {
  const [ready, setReady] = useState(false);
  return (
    <>
      <img src={shotUrl({ id, hash }, "thumb")} alt="" draggable={false} decoding="async" />
      {sharp && (
        <img
          src={shotUrl({ id, hash }, "full")}
          alt=""
          draggable={false}
          decoding="async"
          onLoad={() => setReady(true)}
          className={ready ? "opacity-100" : "opacity-0"}
        />
      )}
    </>
  );
}

function Placeholder() {
  return (
    <div className="screen-placeholder">
      <ImageOff strokeWidth={1.5} />
      <span>No screenshot</span>
    </div>
  );
}
