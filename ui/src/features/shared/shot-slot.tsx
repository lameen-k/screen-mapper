import { ImageUp, Loader2 } from "lucide-react";
import { type CSSProperties, type ReactNode, useRef, useState } from "react";
import type { Screen, Shot, Target } from "@/api/types";
import { Button } from "@/components/ui/button";
import { AppOnly } from "@/demo/app-only";
import { isDemo } from "@/demo/is-demo";
import { cn } from "@/lib/utils";
import { shotUrl } from "@/logic/shots";
import { acceptedImages, useUploadShot } from "./use-upload-shot";

interface Props {
  screen: Screen;
  target: Target;
  state: string;
  shot: Shot | undefined;
  /** Drawn over the screenshot, such as hotspots. */
  overlay?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

/** One screenshot in the target's shape. Drop an image on it to add or replace the screenshot. */
export function ShotSlot({ screen, target, state, shot, overlay, className, style }: Props) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { upload, isPending } = useUploadShot();
  const send = (file: File | undefined) => upload({ screenId: screen.id, targetId: target.id, state }, file);

  return (
    <div
      className={cn("relative overflow-hidden rounded-xl border bg-muted", over && "ring-2 ring-primary", className)}
      style={{ aspectRatio: shot ? `${shot.width} / ${shot.height}` : `${target.width} / ${target.height}`, ...style }}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        send(event.dataTransfer.files[0]);
      }}
    >
      {shot ? (
        <>
          <img
            key={shot.hash}
            src={shotUrl(shot, "full")}
            alt={`${screen.title} on ${target.name}${state === "default" ? "" : `, ${state}`}`}
            draggable={false}
            className="size-full bg-cover bg-top object-cover object-top"
            style={{ backgroundImage: `url("${shotUrl(shot, "thumb")}")` }}
          />
          {overlay}
        </>
      ) : (
        <div className="absolute inset-0 grid place-content-center justify-items-center gap-3 p-4 text-center text-muted-foreground">
          <ImageUp className="size-5" strokeWidth={1.5} />
          <p className="text-xs text-balance">{isDemo ? "No screenshot." : "No screenshot. Drop or paste one here."}</p>
          <AppOnly>
            <Button variant="outline" size="xs" onClick={() => input.current?.click()}>
              Choose a file
            </Button>
          </AppOnly>
          <input
            ref={input}
            type="file"
            accept={acceptedImages}
            hidden
            onChange={(event) => {
              send(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </div>
      )}
      {isPending && (
        <div className="absolute inset-0 grid place-items-center bg-background/70" role="status" aria-label="Uploading">
          <Loader2 className="size-5 animate-spin" />
        </div>
      )}
    </div>
  );
}
