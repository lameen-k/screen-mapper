import { Bot, Redo2, Undo2, User, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Change, ChangeEntry } from "@/api/types";
import { Button } from "@/components/ui/button";
import { AppOnly } from "@/demo/app-only";
import { timeAgo } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { describeChange, describeEntry, sortEntries } from "@/logic/history";
import { IconButton } from "../shared/icon-button";
import { useWorkspace } from "../workspace/workspace-context";
import { ChangeMark } from "./change-mark";
import { useHistory } from "./use-history";

/** Every change to the map, newest first. Choosing one points it out on the canvas. */
export function HistoryPanel() {
  const { setHistoryOpen, shownChange, showChange } = useWorkspace();
  const { changes, travel } = useHistory();
  return (
    <section aria-label="History" className="flex w-[340px] shrink-0 flex-col border-l bg-background">
      <header className="flex h-11 shrink-0 items-center justify-between pr-2 pl-4">
        <h2 className="font-semibold">History</h2>
        <IconButton label="Close history" size="icon-xs" onClick={() => setHistoryOpen(false)}>
          <X />
        </IconButton>
      </header>
      {changes?.length === 0 && <p className="px-4 text-muted-foreground">Nothing has changed yet. Edits and syncs will be listed here.</p>}
      <ol className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {changes?.map((change) => (
          <ChangeRow
            key={change.id}
            change={change}
            shown={change.id === shownChange?.id}
            onShow={() => showChange(change.id === shownChange?.id ? null : change.id)}
            onTravel={() => travel({ direction: change.undone ? "redo" : "undo", changeId: change.id })}
          />
        ))}
      </ol>
    </section>
  );
}

interface RowProps {
  change: Change;
  shown: boolean;
  onShow: () => void;
  onTravel: () => void;
}

function ChangeRow({ change, shown, onShow, onTravel }: RowProps) {
  const row = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (shown) row.current?.scrollIntoView({ block: "nearest" });
  }, [shown]);
  const Icon = change.actor === "user" ? User : Bot;
  const label = change.undone ? "Redo this change" : "Undo this change";
  return (
    <li ref={row} className={cn("rounded-md", shown && "bg-primary/8")}>
      <div className="flex items-start pr-1 rounded-md hover:bg-accent/60">
        <button type="button" aria-expanded={shown} onClick={onShow} className="flex min-w-0 flex-1 items-start gap-2 rounded-md p-2 text-left">
          <Icon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0">
            <span className={cn("block", change.undone && "text-muted-foreground line-through")}>{describeChange(change)}</span>
            <time dateTime={change.at} title={new Date(change.at).toLocaleString()} className="block text-xs text-muted-foreground">
              {timeAgo(change.at)}
              {change.undone && " · undone"}
            </time>
          </span>
        </button>
        <AppOnly>
          <IconButton label={label} size="icon-xs" className="mt-1.5 text-muted-foreground" onClick={onTravel}>
            {change.undone ? <Redo2 /> : <Undo2 />}
          </IconButton>
        </AppOnly>
      </div>
      {shown && change.entries.length > 0 && <EntryList entries={sortEntries(change.entries)} />}
    </li>
  );
}

const SHORT = 12;

function EntryList({ entries }: { entries: ChangeEntry[] }) {
  const { screensById, select } = useWorkspace();
  const [all, setAll] = useState(false);
  const shown = all || entries.length <= SHORT + 1 ? entries : entries.slice(0, SHORT);
  return (
    <ul className="pr-1 pb-2 pl-6">
      {shown.map((entry) => {
        const screenId = entry.screenIds.find((id) => screensById.has(id));
        return (
          <li key={entry.id}>
            <button
              type="button"
              disabled={!screenId}
              onClick={() => screenId && select(screenId)}
              className="flex w-full items-start gap-2 rounded-md px-2 py-1 text-left text-xs enabled:hover:bg-accent"
            >
              <ChangeMark action={entry.action} />
              <span className="min-w-0">
                <span className="block truncate">{entry.name || "Unnamed"}</span>
                {(entry.action === "changed" || entry.item === "shot") && (
                  <span className="block text-muted-foreground">{describeEntry(entry)}</span>
                )}
              </span>
            </button>
          </li>
        );
      })}
      {shown.length < entries.length && (
        <li>
          <Button variant="ghost" size="xs" className="text-muted-foreground" onClick={() => setAll(true)}>
            Show {entries.length - shown.length} more
          </Button>
        </li>
      )}
    </ul>
  );
}
