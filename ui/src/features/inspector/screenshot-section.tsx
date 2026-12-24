import { Plus, RefreshCw, Trash2, Upload } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { api } from "@/api/client";
import { useChange } from "@/api/queries";
import type { Hotspot, Screen } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { timeAgo } from "@/lib/labels";
import { DEFAULT_STATE } from "@/logic/shots";
import { ConfirmDialog } from "../shared/confirm-dialog";
import { IconButton } from "../shared/icon-button";
import { ShotSlot } from "../shared/shot-slot";
import { acceptedImages, useUploadShot } from "../shared/use-upload-shot";
import { useWorkspace } from "../workspace/workspace-context";
import { HotspotLayer } from "./hotspot-layer";

/** The screenshot in each state, on the current target. */
export function ScreenshotSection({ screen }: { screen: Screen }) {
  const { target, shots, connections, editing, select } = useWorkspace();
  const [state, setState] = useState(DEFAULT_STATE);
  const [deleting, setDeleting] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { upload } = useUploadShot();
  const removeShot = useChange(api.deleteShot);
  const saveHotspot = useChange(({ id, hotspot }: { id: string; hotspot: Hotspot }) => api.updateConnection(id, { hotspots: { [target.id]: hotspot } }));

  const existing = shots.states(screen.id, target.id).map((shot) => shot.state);
  const states = [...new Set([DEFAULT_STATE, ...existing, state])];
  const shot = shots.get(screen.id, target.id, state);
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
        <div role="group" aria-label="State" className="flex min-w-0 flex-1 flex-wrap gap-1">
          {states.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={name === state}
              onClick={() => setState(name)}
              className="h-6 rounded-md px-2 text-xs text-muted-foreground capitalize hover:bg-accent aria-pressed:bg-accent aria-pressed:font-medium aria-pressed:text-foreground"
            >
              {name}
            </button>
          ))}
          <AddState onAdd={setState} />
        </div>
        {shot && (
          <>
            <IconButton label="Replace screenshot" size="icon-xs" onClick={() => input.current?.click()}>
              <Upload />
            </IconButton>
            <IconButton label="Delete screenshot" size="icon-xs" onClick={() => setDeleting(true)}>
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
      <ShotSlot
        screen={screen}
        target={target}
        state={state}
        shot={shot}
        className="mx-auto max-h-[520px]"
        style={{ width: `min(100%, ${(520 * (shot?.width ?? target.width)) / (shot?.height ?? target.height)}px)` }}
        overlay={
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
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete this screenshot?"
        action="Delete screenshot"
        onConfirm={() => shot && removeShot.mutate(shot.id, { onSuccess: () => setState(DEFAULT_STATE) })}
      >
        The {state} screenshot on {target.name}. This cannot be undone.
      </ConfirmDialog>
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
        <Button variant="ghost" size="icon-xs" aria-label="Add a state">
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
