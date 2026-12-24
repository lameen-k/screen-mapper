import type { Screen } from "@/api/types";
import { describeEntry, entriesOf } from "@/logic/history";
import { useWorkspace } from "../workspace/workspace-context";
import { ChangeMark } from "./change-mark";

/** In the inspector: what the shown change did to this screen. */
export function ShownChangeNote({ screen }: { screen: Screen }) {
  const { shownChange } = useWorkspace();
  const entries = shownChange ? entriesOf(shownChange, screen.id) : [];
  if (entries.length === 0) return null;
  return (
    <section aria-label="In this change" className="bg-muted/50 px-4 py-3">
      <h3 className="mb-1.5 font-semibold">In this change</h3>
      <ul className="grid gap-1.5">
        {entries.map((entry) => (
          <li key={entry.id} className="flex items-start gap-2 text-xs">
            <ChangeMark action={entry.action} />
            <span>
              {entry.item === "screen" ? describeEntry(entry) : `${entry.name}: ${describeEntry(entry).toLowerCase()}`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
