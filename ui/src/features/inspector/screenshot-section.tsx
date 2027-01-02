import { Plus, RefreshCw, Trash2, Upload } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { api } from "@/api/client";
import { useChange, useRemove } from "@/api/queries";
import type { Hotspot, Screen } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { appOnly } from "@/demo/app-only";
import { timeAgo } from "@/lib/labels";
import { DEFAULT_STATE, listStates } from "@/logic/shots";
import { IconButton } from "../shared/icon-button";
import { StateList } from "../shared/state-list";
import { ShotSlot } from "../shared/shot-slot";
import { acceptedImages, useUploadShot } from "../shared/use-upload-shot";
import { PANEL_WIDTH } from "../workspace/panel-width";
import { useWorkspace } from "../workspace/workspace-context";
import { HotspotLayer } from "./hotspot-layer";

/** The screenshot in each state, on the current target. */
export function ScreenshotSection({ screen }: { screen: Screen }) {
  const { project, target, shots, connections, editing, setEditing, select } = useWorkspace();
  const [picked, setState] = useState(DEFAULT_STATE);
  // Tappable areas belong to the default screenshot, so that is the one to draw on.
  const drawing = connections.some((c) => c.id === editing && c.fromId === screen.id);
  const state = drawing ? DEFAULT_STATE : picked;
  const input = useRef<HTMLInputElement>(null);
  const { upload } = useUploadShot();
  const removeShot = useRemove(project, api.deleteShot);
  const saveHotspot = useChange(({ id, hotspot }: { id: string; hotspot: Hotspot }) => api.updateConnection(id, { hotspots: { [target.id]: hotspot } }));

  const existing = shots.states(screen.id, target.id).map((shot) => shot.state);
  const states = listStates(screen, [...existing, state]);
  const shot = shots.get(screen.id, target.id, state);
  // At the panel's normal width it is at most 520 pixels high. Any width added to the panel goes to the screenshot.
  const normalWidth = (520 * (shot?.width ?? target.width)) / (shot?.height ?? target.height);
  const place = { screenId: screen.id, targetId: target.id, state };

  const onPaste = useEffectEvent((event: ClipboardEvent) => {
    const image = [...(event.clipboardData?.files ?? [])].find((file) => file.type.startsWith("image/"));
    if (!image) return;
    event.preventDefault();
    upload(place, image);
  });
  useEffect(() => {
    const listener = (event: ClipboardEvent) => onPaste(event);
    window.addEventListener("paste", listener);
    return () => window.removeEventListener("paste", listener);
  }, []);

  return (
    <section aria-label="Screenshot" className="p-4">
      <div className="mb-3 flex items-center gap-1">
        <h2 className="text-xs font-medium text-muted-foreground">{states.length > 1 ? `Inside this screen · ${states.length} states` : "Screenshot"}</h2>
        <div className="flex-1">
          <AddState onAdd={setState} />
        </div>
        {shot && (
          <>
            <IconButton label="Replace screenshot" size="icon-xs" onClick={() => input.current?.click()} {...appOnly}>
              <Upload />
            </IconButton>
            <IconButton
              label="Delete screenshot"
              size="icon-xs"
              onClick={() => {
                setState(DEFAULT_STATE);
                removeShot.mutate(shot.id);
              }}
              {...appOnly}
            >
              <Trash2 />
            </IconButton>
          </>
        )}
        <input
          ref={input}
          type="file"
          accept={acceptedImages}
          hidden
          onChange={(event) => {
            upload(place, event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </div>
      {states.length > 1 && (
        <StateList
          className="mb-3"
          states={states}
          current={state}
          shotOf={(key) => shots.get(screen.id, target.id, key)}
          onSelect={(key) => {
            if (drawing) setEditing(null);
            setState(key);
          }}
        />
      )}
      <ShotSlot
        screen={screen}
        target={target}
        state={state}
        shot={shot}
        className="mx-auto"
        style={{ width: `min(100%, ${normalWidth}px + max(0px, 100cqw - ${PANEL_WIDTH}px))` }}
        overlay={state === DEFAULT_STATE &&
          <HotspotLayer
            connections={connections.filter((c) => c.fromId === screen.id)}
            drawingId={editing}
            onDraw={(id, hotspot) => saveHotspot.mutate({ id, hotspot })}
            onFollow={select}
          />
        }
      />
      {shot && (
        <p className="mt-2.5 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          {shot.stale ? (
            <span className="flex items-center gap-1.5 text-warning">
              <RefreshCw className="size-3" /> The code changed since this was taken, {timeAgo(shot.capturedAt)}
            </span>
          ) : (
            <>
              {shot.width} × {shot.height} · {timeAgo(shot.capturedAt)}
            </>
          )}
        </p>
      )}
    </section>
  );
}

const usualStates = ["empty", "error", "loading"];

function AddState({ onAdd }: { onAdd: (state: string) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const add = (state: string) => {
    const key = state.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (!key) return;
    onAdd(key);
    setName("");
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-xs" aria-label="Add a state" {...appOnly}>
          <Plus />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-56 p-3">
        <p className="mb-2 font-medium">Add a state</p>
        <div className="mb-2 flex gap-1">
          {usualStates.map((state) => (
            <Button key={state} variant="outline" size="xs" className="capitalize" onClick={() => add(state)}>
              {state}
            </Button>
          ))}
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            add(name);
          }}
        >
          <Input aria-label="Another state" placeholder="Another state" value={name} onChange={(event) => setName(event.target.value)} className="h-7" />
        </form>
      </PopoverContent>
    </Popover>
  );
}
