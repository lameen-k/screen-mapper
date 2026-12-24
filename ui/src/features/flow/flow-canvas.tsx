import {
  type Connection as NewConnection,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  type Viewport,
} from "@xyflow/react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { api } from "@/api/client";
import { useChange, useMoveScreens } from "@/api/queries";
import type { ScreenPosition } from "@/api/types";
import { frameSize, layoutInput } from "@/logic/layout";
import { sectionByGroup } from "@/logic/tree";
import { isDrawn } from "@/logic/view";
import { ChangeLegend } from "../history/change-legend";
import { useWorkspace } from "../workspace/workspace-context";
import { buildEdges, buildNodes, type FlowEdge, type FlowNode, reuseNodes } from "./build-graph";
import { CanvasToolbar } from "./canvas-toolbar";
import { useCanvasStore } from "./canvas-store";
import { ConnectionEdge, GroupsEdge } from "./flow-edges";
import { Dots } from "./dots";
import { highlight } from "./highlight";
import { GroupNode } from "./group-node";
import { ScreenNode } from "./screen-node";
import { useAutoLayout } from "./use-auto-layout";
import { MAX_ZOOM, MIN_ZOOM, useCanvasCamera } from "./use-canvas-camera";
import { SmallMap } from "./small-map";
import { ZoomControls } from "./zoom-controls";
import "./flow.css";

const nodeTypes = { screen: ScreenNode, area: GroupNode };
const edgeTypes = { connection: ConnectionEdge, groups: GroupsEdge };

/** Where the canvas was, per project and target, to come back to from another view. */
const lastViewports = new Map<string, Viewport>();

export function FlowCanvas() {
  return (
    <ReactFlowProvider>
      <Canvas />
    </ReactFlowProvider>
  );
}

function Canvas() {
  const workspace = useWorkspace();
  const { map, project, target, shots, flow, mode, openDetails, display, selected, select, route, shownChange, minimapSlot, setEditing } = workspace;
  const { screens, connections, details } = flow;
  const container = useRef<HTMLDivElement>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>([]);
  const dragging = useRef(false);
  const clickedOnCanvas = useRef(false);
  const place = `${project}/${target.id}/${mode}`;

  const frame = useMemo(() => frameSize(target), [target]);
  const camera = useCanvasCamera(container, frame.width);
  const sections = useMemo(() => sectionByGroup(map.groups, screens), [map.groups, screens]);
  const layout = useAutoLayout(useMemo(() => layoutInput(sections, connections, frame), [sections, connections, frame]));

  const built = useMemo(
    () => layout && buildNodes({ sections, layout, frame, target, shots, details }),
    [sections, layout, frame, target, shots, details],
  );
  const pointedOut = useMemo(() => {
    if (route) return route.map((step) => step.id);
    return shownChange?.entries.filter((entry) => entry.item === "connection").map((entry) => entry.id) ?? [];
  }, [route, shownChange]);
  const edges = useMemo<FlowEdge[]>(
    () => (layout ? buildEdges({ screens, connections, layout, display, pointedOut }) : []),
    [screens, connections, layout, display, pointedOut],
  );
  useEffect(() => {
    if (built && !dragging.current) setNodes((previous) => reuseNodes(previous, built));
  }, [built, setNodes]);

  // Highlighting
  const selectedId = selected?.id ?? null;
  useLayoutEffect(() => {
    const drawn = connections.filter((connection) => isDrawn(connection, display));
    useCanvasStore.setState(highlight({ selectedId, route, change: shownChange, screens, connections, drawn }));
  }, [screens, connections, display, route, shownChange, selectedId]);

  // Camera: first look, then follow the selection and the route.
  const shownPlace = useRef<string>(undefined);
  const ready = nodes.length > 0;
  useEffect(() => {
    if (!ready || shownPlace.current === place) return;
    shownPlace.current = place;
    const last = lastViewports.get(place);
    if (last) camera.restore(last);
    else if (!selectedId) camera.toAll({ instant: true });
  }, [ready, place, camera, selectedId]);
  useEffect(() => {
    if (!ready || !selectedId) return;
    const stay = clickedOnCanvas.current && camera.canSee(selectedId);
    clickedOnCanvas.current = false;
    if (!stay) camera.toNodes([selectedId], { maxZoom: 0.7, padding: "8%" });
  }, [ready, selectedId, camera]);
  useEffect(() => {
    if (ready && route?.length) {
      const ids = route.flatMap((step) => [step.fromId, step.toId]);
      // Leaves room for the list of steps on the right.
      camera.toNodes(ids, { maxZoom: 0.8, padding: { left: "40px", y: "40px", right: "330px" } });
    }
  }, [ready, route, camera]);

  const shownChangeId = shownChange?.id;
  useEffect(() => {
    if (!ready || !shownChangeId) return;
    const { marks, brightScreens } = useCanvasStore.getState();
    if (marks) camera.toNodes([...(brightScreens ?? [])], { maxZoom: 0.7, padding: { top: "90px", x: "40px", bottom: "60px" } });
  }, [ready, shownChangeId, camera]);
  const followTidy = useRef(false);
  const refit = useRef(false);
  useEffect(() => {
    if (!followTidy.current) return;
    followTidy.current = false;
    if (selectedId && !camera.canSee(selectedId)) camera.toNodes([selectedId], { maxZoom: 0.7 });
  }, [nodes, selectedId, camera]);

  // Showing or hiding screens changes the size of the map.
  const shownHidden = useRef(display.showHidden);
  useEffect(() => {
    if (shownHidden.current === display.showHidden) return;
    shownHidden.current = display.showHidden;
    refit.current = true;
  }, [display.showHidden]);
  useEffect(() => {
    if (!refit.current) return;
    refit.current = false;
    if (!selectedId) camera.toAll();
  }, [nodes, selectedId, camera]);

  // After opening or closing a screen's details, look at the screen with what is left around it.
  const lookAt = useRef<{ id: string; layout: typeof layout; nodes?: FlowNode[] }>(null);
  useEffect(() => {
    useCanvasStore.setState({
      openDetails: (id, open) => {
        lookAt.current = { id, layout };
        // Something selected inside would keep it open.
        if (!open && details.get(id)?.some((screen) => screen.id === selectedId)) select(id);
        openDetails(id, open);
      },
    });
  }, [openDetails, details, layout, selectedId, select]);
  useEffect(() => {
    // First the new arrangement arrives, then the nodes move to it. Before that there is nothing to look at.
    const wanted = lookAt.current;
    if (!wanted || wanted.layout === layout) return;
    wanted.nodes ??= nodes;
    if (wanted.nodes === nodes) return;
    const { id } = wanted;
    lookAt.current = null;
    camera.toNodes([id, ...(details.get(id) ?? []).map((screen) => screen.id)], { maxZoom: 0.6, padding: "10%" });
  }, [nodes, layout, details, camera]);

  // Editing
  const { mutate: save } = useMoveScreens(project);
  const move = (places: Omit<ScreenPosition, "simplified">[]) => save(places.map((place) => ({ ...place, simplified: mode === "simple" })));
  const { mutateAsync: createConnection } = useChange((input: { fromId: string; toId: string }) =>
    api.createConnection(project, input),
  );
  const connect = useCallback(
    async ({ source, target: end }: NewConnection) => {
      if (source === end) return;
      const connection = await createConnection({ fromId: source, toId: end });
      clickedOnCanvas.current = true;
      select(source);
      setEditing(connection.id);
    },
    [createConnection, select, setEditing],
  );
  const setConnecting = (active: boolean) => container.current?.toggleAttribute("data-connecting", active);

  return (
    <div ref={container} className="flow relative size-full" data-focus={selectedId || route || shownChange ? "" : undefined}>
      <Dots />
      <ReactFlow<FlowNode, FlowEdge>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onNodeClick={(_, node) => {
          if (node.type === "area") return camera.toNodes([node.id], { maxZoom: 0.6 });
          clickedOnCanvas.current = true;
          select(node.id);
        }}
        onEdgeClick={(_, edge) => edge.type === "connection" && select(edge.target)}
        onPaneClick={() => select(null)}
        onNodeDragStart={() => {
          dragging.current = true;
        }}
        onNodeDragStop={(_, _node, moved) => {
          dragging.current = false;
          move(moved.map(({ id, position }) => ({ screenId: id, x: Math.round(position.x), y: Math.round(position.y) })));
        }}
        onConnectStart={() => setConnecting(true)}
        onConnectEnd={() => setConnecting(false)}
        onConnect={(connection) => void connect(connection)}
        onMoveEnd={(_, viewport) => lastViewports.set(place, viewport)}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        nodeDragThreshold={4}
        panOnScroll
        elementsSelectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        disableKeyboardA11y
        deleteKeyCode={null}
        onlyRenderVisibleElements={screens.length > 150}
        attributionPosition="bottom-center"
      >
        <SmallMap slot={minimapSlot} nodes={nodes} canvas={container} />
      </ReactFlow>
      <ZoomControls onFit={() => camera.toAll()} />
      <ChangeLegend />
      <CanvasToolbar
        onTidy={(positions) => {
          followTidy.current = true;
          move(positions);
        }}
      />
    </div>
  );
}
