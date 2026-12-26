import type { UpdateStatus } from "@/api/types";
import { updateText } from "./update-action";

/** How far the download of a new version is. */
export function DownloadProgress({ status }: { status: UpdateStatus }) {
  const text = updateText(status);
  return (
    <div className="grid gap-2">
      <div className="flex justify-between gap-4">
        <p className="font-medium" aria-live="polite">
          {text}
        </p>
        <span className="text-muted-foreground tabular-nums">{status.percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={text}
        aria-valuenow={status.percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 overflow-hidden rounded-full bg-secondary"
      >
        <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${status.percent}%` }} />
      </div>
    </div>
  );
}
