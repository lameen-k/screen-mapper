import { X } from "lucide-react";
import type { ChangeAction } from "@/api/types";
import { changeOnMap, describeChange } from "@/logic/history";
import { IconButton } from "../shared/icon-button";
import { useWorkspace } from "../workspace/workspace-context";
import { ChangeMark, markLabel } from "./change-mark";

/** Explains the marks while the canvas points out a change. */
export function ChangeLegend() {
  const { map, shownChange, showChange } = useWorkspace();
  if (!shownChange) return null;
  const { screens, connections } = changeOnMap(shownChange, map);
  const actions = [...screens.values(), ...connections.values()];
  const used = (["added", "changed", "removed"] as ChangeAction[]).filter((action) => actions.includes(action));
  return (
    <section aria-label="Shown change" className="absolute top-3 left-3 z-10 flex max-w-80 items-start gap-1 rounded-lg border bg-background py-1.5 pr-1.5 pl-3">
      <div className="min-w-0 py-0.5">
        <p className="font-medium">{describeChange(shownChange)}</p>
        {used.length > 0 ? (
          <ul className="mt-1.5 flex gap-3 text-xs text-muted-foreground">
            {used.map((action) => (
              <li key={action} className="flex items-center gap-1.5">
                <ChangeMark action={action} /> {markLabel(action)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-0.5 text-xs text-muted-foreground">Nothing of it is on the map now.</p>
        )}
      </div>
      <IconButton label="Stop showing" hint="Esc" size="icon-xs" onClick={() => showChange(null)}>
        <X />
      </IconButton>
    </section>
  );
}
