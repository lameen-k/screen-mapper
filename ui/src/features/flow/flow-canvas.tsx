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
import { useAbout } from "@/demo/about-store";
import { isDemo } from "@/demo/is-demo";
import { frameSize, layoutInput } from "@/logic/layout";
import { sectionByGroup } from "@/logic/tree";
import { isDrawn } from "@/logic/view";
import { ChangeLegend } from "../history/change-legend";
import { usePanelWidth } from "../workspace/panel-width";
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

/** Milliseconds in which a new arrangement counts as caused by what was just looked at. */
const LOOK_AGAIN_WITHIN = 3000;

function Canvas() {
  const workspace = useWorkspace();
  const { map, project, target, shots, flow, mode, openDetails, display, selected, select, route, shownChange, minimapSlot, setEditing } = workspace;
  const { screens, connections, details } = flow;
  const container = useRef<HTMLDivElement>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>([]);
  const dragging = useRef(false);
  const clickedOnCanvas = useRef(false);
  const place = `${project}/${target.id}`;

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
  // What is looked at may open details, which moves everything a moment later. Then it looks once more.
  const lookAgain = useRef<{ look: () => void; since: number }>(null);
  const look = useCallback((now: () => void) => {
    now();
    lookAgain.current = { look: now, since: performance.now() };
  }, []);
  const shownPlace = useRef<string>(undefined);
  const ready = nodes.length > 0;
  useEffect(() => {
    if (!ready || shownPlace.current === place) return;
    shownPlace.current = place;
    const last = lastViewports.get(place);
    if (last) camera.restore(last);
    else if (!selectedId) camera.toAll({ instant: true });
  }, [ready, place, camera, selectedId]);
  // The simplified and the detailed flow are arranged differently. What is looked at stays where it is.
  const shownMode = useRef(mode);
  useEffect(() => {
    if (shownMode.current === mode) return;
    shownMode.current = mode;
    lookAgain.current = null;
    camera.hold(nodes, selectedId && camera.canSee(selectedId) ? selectedId : null);
  }, [mode, nodes, selectedId, camera]);
  useEffect(() => camera.follow(nodes), [nodes, camera]);
  useEffect(() => {
    lookAgain.current = null;
    if (!ready || !selectedId) return;
    const stay = clickedOnCanvas.current && camera.canSee(selectedId);
    clickedOnCanvas.current = false;
    if (!stay) look(() => camera.toNodes([selectedId], { maxZoom: 0.7, padding: "8%" }));
  }, [ready, selectedId, camera, look]);
  useEffect(() => {
    if (ready && route?.length) {
      const ids = route.flatMap((step) => [step.fromId, step.toId]);
      // Leaves room for the list of steps on the right.
      look(() => camera.toNodes(ids, { maxZoom: 0.8, padding: { left: "40px", y: "40px", right: "330px" } }));
    }
  }, [ready, route, camera, look]);

  const shownChangeId = shownChange?.id;
  useEffect(() => {
    if (!ready || !shownChangeId) return;
    look(() => {
      const { marks, brightScreens } = useCanvasStore.getState();
      if (marks) camera.toNodes([...(brightScreens ?? [])], { maxZoom: 0.7, padding: { top: "90px", x: "40px", bottom: "60px" } });
    });
  }, [ready, shownChangeId, camera, look]);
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

  // The panel beside the demo takes room from the map.
  const aboutOpen = useAbout((state) => state.open);
  useEffect(() => camera.keepAll(), [aboutOpen, camera]);

  // So does a wider panel on the right. The selected screen stays in view if it was.
  const panelWidth = usePanelWidth((state) => state.width);
  const shownPanelWidth = useRef(panelWidth);
  useEffect(() => {
    const taken = panelWidth - shownPanelWidth.current;
    shownPanelWidth.current = panelWidth;
    if (taken === 0) return;
    if (!selectedId) camera.keepAll();
    else if (!camera.canSee(selectedId) && camera.canSee(selectedId, taken)) camera.toNodes([selectedId], { maxZoom: 0.7 });
  }, [panelWidth, selectedId, camera]);

  // After opening or closing a screen's details, look at the screen with what is left around it.
  useEffect(() => {
    useCanvasStore.setState({
      openDetails: (id, open) => {
        // Something selected inside would keep it open.
        if (!open && details.get(id)?.some((screen) => screen.id === selectedId)) select(id);
        openDetails(id, open);
        const ids = [id, ...(details.get(id) ?? []).map((screen) => screen.id)];
        lookAgain.current = { look: () => camera.toNodes(ids, { maxZoom: 0.6, padding: "10%" }), since: performance.now() };
      },
    });
  }, [openDetails, details, selectedId, select, camera]);

  // First a new arrangement arrives, then the nodes move to it.
  const arrangement = useRef<{ layout: typeof layout; before: FlowNode[] | null }>({ layout, before: null });
  useEffect(() => {
    const seen = arrangement.current;
    if (seen.layout !== layout) {
      arrangement.current = { layout, before: nodes };
      return;
    }
    if (!seen.before || seen.before === nodes) return;
    seen.before = null;
    const again = lookAgain.current;
    lookAgain.current = null;
    // A later arrangement comes from an edit or a sync, which should not move the camera.
    if (again && performance.now() - again.since < LOOK_AGAIN_WITHIN) again.look();
  }, [nodes, layout]);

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
          camera.release();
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
        nodesConnectable={!isDemo}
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
