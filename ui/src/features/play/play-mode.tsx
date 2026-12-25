import { ArrowLeft, ChevronLeft, ChevronRight, ImageOff, RotateCcw, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { Connection } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { connectionKinds } from "@/lib/labels";
import { hotspotStyle } from "@/logic/hotspot";
import { DEFAULT_STATE, listStates, shotUrl } from "@/logic/shots";
import { usableConnections } from "@/logic/view";
import { IconButton } from "../shared/icon-button";
import { StateList } from "../shared/state-list";
import { useWorkspace } from "../workspace/workspace-context";

/** Walk through the app: tap a marked area to go to the screen behind it. */
export function PlayMode({ startId, onClose }: { startId: string; onClose: () => void }) {
  const { map, target, screensById, shots, select } = useWorkspace();
  const [visited, setVisited] = useState([{ id: startId, state: DEFAULT_STATE }]);
  const [showAreas, setShowAreas] = useState(false);
  const { id: currentId, state } = visited[visited.length - 1];
  const screen = screensById.get(currentId);
  const shot = shots.get(currentId, target.id, state);
  const connections = useMemo(
    () => usableConnections(map, target.id).filter((c) => c.fromId === currentId && c.toId !== currentId && c.lifecycle === "active"),
    [map, target.id, currentId],
  );
  // Tappable areas belong to the default screenshot. In other states, the way on is in the list.
  const areas = shot && state === DEFAULT_STATE ? connections.filter((connection) => connection.hotspots[target.id]) : [];
  const buttons = connections.filter((connection) => !areas.includes(connection));

  const taken = shots.states(currentId, target.id);
  const states = screen ? listStates(screen, taken.map((item) => item.state)).filter(({ key }) => key === DEFAULT_STATE || taken.some((item) => item.state === key)) : [];
  const step = states.findIndex(({ key }) => key === state);

  useEffect(() => {
    for (const other of shots.states(currentId, target.id)) new Image().src = shotUrl(other, "full");
  }, [shots, currentId, target.id]);
  useEffect(() => {
    for (const { toId } of connections) {
      const next = shots.get(toId, target.id);
      if (next) new Image().src = shotUrl(next, "full");
    }
  }, [connections, shots, target.id]);

  const go = ({ toId }: Connection) => {
    setShowAreas(false);
    setVisited((list) => [...list, { id: toId, state: DEFAULT_STATE }]);
  };
  // Still the same screen, so this is not a step to go back from.
  const show = (next: string) => {
    setShowAreas(false);
    setVisited((list) => [...list.slice(0, -1), { id: currentId, state: next }]);
  };
  const move = (by: number) => {
    const next = states[step + by];
    if (next) show(next.key);
    return Boolean(next);
  };
  const back = () => setVisited((list) => (list.length > 1 ? list.slice(0, -1) : list));
  const close = () => {
    select(currentId);
    onClose();
  };
  if (!screen) return null;

  return (
    <Dialog open onOpenChange={close}>
      <DialogContent
        showCloseButton={false}
        className="dark top-0 left-0 flex h-dvh max-w-none translate-x-0 translate-y-0 gap-0 rounded-none border-0 bg-neutral-950 p-0 text-foreground sm:max-w-none"
        // Focus the page, not the first button, whose tooltip would open.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") move(1);
          if (event.key === "ArrowLeft" && !move(-1)) back();
        }}
      >
        <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-5 p-8" onClick={() => setShowAreas(true)}>
          <div
            className="relative min-h-0 max-w-full shrink overflow-hidden rounded-[28px] bg-neutral-900 ring-6 ring-neutral-800"
            style={{ aspectRatio: shot ? `${shot.width} / ${shot.height}` : `${target.width} / ${target.height}`, height: `min(100%, ${target.height}px)` }}
          >
            {shot ? (
              <img key={shot.id} src={shotUrl(shot, "full")} alt={states.length > 1 ? `${screen.title}, ${states[step]?.title}` : screen.title} draggable={false} className="size-full animate-in duration-150 fade-in-60" />
            ) : (
              <div className="grid size-full place-content-center justify-items-center gap-2 p-6 text-center text-muted-foreground">
                <ImageOff className="size-6" strokeWidth={1.5} />
                <p className="font-medium text-foreground">{screen.title}</p>
                No screenshot on {target.name}
              </div>
            )}
            {areas.map((connection) => (
              <button
                key={connection.id}
                type="button"
                aria-label={`${connection.trigger || "Go"}, to ${screensById.get(connection.toId)?.title}`}
                data-shown={showAreas || undefined}
                className="absolute rounded-md border border-transparent transition-colors duration-150 hover:border-primary hover:bg-primary/20 focus-visible:border-primary focus-visible:bg-primary/20 data-shown:border-primary data-shown:bg-primary/25"
                style={hotspotStyle(connection.hotspots[target.id]!)}
                onClick={(event) => {
                  event.stopPropagation();
                  go(connection);
                }}
              />
            ))}
          </div>
          {states.length > 1 && (
            <div className="flex shrink-0 items-center gap-2" onClick={(event) => event.stopPropagation()}>
              <IconButton label="Previous state" hint="←" disabled={step <= 0} onClick={() => move(-1)}>
                <ChevronLeft />
              </IconButton>
              <p className="min-w-40 text-center" aria-live="polite">
                <span className="font-medium">{states[step]?.title}</span>{" "}
                <span className="text-muted-foreground tabular-nums">
                  {step + 1} of {states.length}
                </span>
              </p>
              <IconButton label="Next state" hint="→" disabled={step === states.length - 1} onClick={() => move(1)}>
                <ChevronRight />
              </IconButton>
            </div>
          )}
        </div>
        <aside className="flex w-72 shrink-0 flex-col border-l bg-background">
          <header className="flex items-start gap-2 p-4">
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-base">{screen.title}</DialogTitle>
              <DialogDescription className="text-xs">{screen.description || "No description"}</DialogDescription>
            </div>
            <IconButton label="Stop playing" hint="Esc" onClick={close}>
              <X />
            </IconButton>
          </header>
          <div className="flex gap-2 px-4 pb-4">
            <Button variant="outline" size="sm" disabled={visited.length === 1} onClick={back}>
              <ArrowLeft /> Back
            </Button>
            <Button variant="outline" size="sm" disabled={visited.length === 1} onClick={() => setVisited([{ id: startId, state: DEFAULT_STATE }])}>
              <RotateCcw /> Restart
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto border-t p-4">
            {states.length > 1 && (
              <section className="mb-5">
                <h2 className="mb-2 text-xs font-medium text-muted-foreground">Inside this screen</h2>
                <StateList states={states} current={state} shotOf={(key) => shots.get(currentId, target.id, key)} onSelect={show} />
              </section>
            )}
            {areas.length > 0 && (
              <p className="mb-4 text-xs text-muted-foreground">
                {areas.length === 1 ? "One area" : `${areas.length} areas`} on this screen can be tapped. Click beside the screen to see them.
              </p>
            )}
            {buttons.length > 0 && (
              <>
                <h2 className="mb-2 text-xs font-medium text-muted-foreground">{areas.length > 0 ? "Other ways on" : "Ways on"}</h2>
                <ul className="grid gap-1.5">
                  {buttons.map((connection) => (
                    <li key={connection.id}>
                      <button type="button" onClick={() => go(connection)} className="w-full rounded-md border px-3 py-2 text-left hover:bg-accent">
                        <span className="block font-medium">{connection.trigger || connectionKinds[connection.kind]}</span>
                        <span className="block text-xs text-muted-foreground">to {screensById.get(connection.toId)?.title}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {connections.length === 0 && <p className="text-muted-foreground">Nothing leads on from here.</p>}
          </div>
        </aside>
      </DialogContent>
    </Dialog>
  );
}
