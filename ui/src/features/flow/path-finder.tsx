import { ArrowUpDown, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { shortestPath } from "@/logic/path";
import { usableConnections } from "@/logic/view";
import { IconButton } from "../shared/icon-button";
import { ScreenPicker } from "../shared/screen-picker";
import { useWorkspace } from "../workspace/workspace-context";

/** Shortest way from one screen to another. The canvas highlights it with numbered arrows. */
export function PathFinder({ onClose }: { onClose: () => void }) {
  const { map, target, selected, select, screensById, setRoute } = useWorkspace();
  const [from, setFrom] = useState(() => selected?.id ?? map.screens.find((screen) => screen.isEntry)?.id ?? null);
  const [to, setTo] = useState<string | null>(null);
  const steps = useMemo(
    () => (from && to ? shortestPath(usableConnections(map, target.id), from, to) : undefined),
    [map, target.id, from, to],
  );
  useEffect(() => setRoute(steps?.length ? steps : null), [steps, setRoute]);
  const title = (id: string) => screensById.get(id)?.title;

  return (
    <section aria-label="Find a path" className="w-72 rounded-lg border bg-background p-3">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-semibold">Find a path</h2>
        <IconButton label="Close" size="icon-xs" onClick={onClose}>
          <X />
        </IconButton>
      </div>
      <div className="flex items-center gap-1.5">
        <div className="grid min-w-0 flex-1 gap-1.5">
          <ScreenPicker label="From" value={from} onChange={setFrom} />
          <ScreenPicker label="To" value={to} onChange={setTo} />
        </div>
        <IconButton
          label="Swap"
          onClick={() => {
            setFrom(to);
            setTo(from);
          }}
        >
          <ArrowUpDown />
        </IconButton>
      </div>
      <div aria-live="polite" className="mt-3 text-muted-foreground">
        {!to && "Choose where to go. The shortest way is highlighted on the map."}
        {steps?.length === 0 && "That is the same screen."}
        {steps === null && (
          <p>
            There is no way from <b className="text-foreground">{title(from!)}</b> to{" "}
            <b className="text-foreground">{title(to!)}</b> on {target.name}.
          </p>
        )}
      </div>
      {steps && steps.length > 0 && (
        <ol className="-mx-1.5 max-h-72 overflow-y-auto">
          {steps.map((step, index) => (
            <li key={step.id}>
              <button type="button" onClick={() => select(step.toId)} className="flex w-full gap-2.5 rounded-md px-1.5 py-1.5 text-left hover:bg-accent">
                <span className="mt-px grid size-[18px] shrink-0 place-items-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">
                  {index + 1}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{title(step.toId)}</span>
                  <span className="block truncate text-xs text-muted-foreground">{step.trigger || "Continue"}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
