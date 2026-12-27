import { ArrowDownLeft, ArrowUpRight, Lock, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { api } from "@/api/client";
import { useChange } from "@/api/queries";
import type { Connection, Screen } from "@/api/types";
import { Button } from "@/components/ui/button";
import { AppOnly } from "@/demo/app-only";
import { connectionKinds } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { IconButton } from "../shared/icon-button";
import { ScreenPicker } from "../shared/screen-picker";
import { useWorkspace } from "../workspace/workspace-context";
import { ConnectionEditor } from "./connection-editor";

/** Where the screen leads, and what leads to it. */
export function ConnectionsSection({ screen }: { screen: Screen }) {
  const { connections, project, setEditing } = useWorkspace();
  const [adding, setAdding] = useState(false);
  const create = useChange((toId: string) => api.createConnection(project, { fromId: screen.id, toId }));
  const outgoing = connections.filter((connection) => connection.fromId === screen.id);
  const incoming = connections.filter((connection) => connection.toId === screen.id && connection.fromId !== screen.id);

  return (
    <section aria-label="Connections" className="px-4 py-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Leads to</h3>
        <AppOnly>
          <IconButton label="Add a connection" size="icon-xs" aria-pressed={adding} onClick={() => setAdding(!adding)}>
            <Plus />
          </IconButton>
        </AppOnly>
      </div>
      {adding && (
        <ScreenPicker
          label="Screen it leads to"
          value={null}
          exclude={(other) => other.id === screen.id}
          className="my-1.5"
          onChange={(toId) =>
            create.mutate(toId, {
              onSuccess: (connection) => {
                setAdding(false);
                setEditing(connection.id);
              },
            })
          }
        />
      )}
      <ConnectionList connections={outgoing} direction="out" empty="Nothing yet." />
      <h3 className="mt-3 font-semibold">Reached from</h3>
      <ConnectionList connections={incoming} direction="in" empty="Nothing yet." />
    </section>
  );
}

const alwaysShown = 6;

interface ListProps {
  connections: Connection[];
  direction: "in" | "out";
  empty: string;
}

function ConnectionList({ connections, direction, empty }: ListProps) {
  const [all, setAll] = useState(false);
  const { editing } = useWorkspace();
  if (connections.length === 0) return <p className="py-1 text-xs text-muted-foreground">{empty}</p>;
  // Tab switches and back links are the least informative, so they come last.
  const rank = ({ kind }: Connection) => (kind === "tab" ? 2 : kind === "back" ? 1 : 0);
  const sorted = [...connections].sort((a, b) => rank(a) - rank(b));
  const shown = all || sorted.length <= alwaysShown + 1 ? sorted : sorted.filter((c, i) => i < alwaysShown || c.id === editing);
  return (
    <ul className="-mx-1.5 mt-1">
      {shown.map((connection) => (
        <ConnectionRow key={connection.id} connection={connection} direction={direction} />
      ))}
      {shown.length < sorted.length && (
        <li>
          <Button variant="ghost" size="xs" className="text-muted-foreground" onClick={() => setAll(true)}>
            Show {sorted.length - shown.length} more
          </Button>
        </li>
      )}
    </ul>
  );
}

/** Trigger and kind, leaving out what goes without saying. */
function describe({ trigger, kind }: Connection): string {
  const kindName = kind === "push" || trigger === connectionKinds[kind] ? "" : connectionKinds[kind];
  return [trigger, kindName].filter(Boolean).join(" · ") || "No trigger";
}

function ConnectionRow({ connection, direction }: { connection: Connection; direction: "in" | "out" }) {
  const { screensById, select, editing, setEditing } = useWorkspace();
  const other = screensById.get(direction === "out" ? connection.toId : connection.fromId);
  const Icon = direction === "out" ? ArrowUpRight : ArrowDownLeft;
  if (!other) return null;
  if (editing === connection.id) return <ConnectionEditor connection={connection} title={other.title} />;
  return (
    <li className="group/row flex items-center rounded-md pr-1 hover:bg-accent/70">
      <button type="button" onClick={() => select(other.id)} className="flex min-w-0 flex-1 items-start gap-2 rounded-md px-1.5 py-1.5 text-left">
        <Icon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0">
          <span className={cn("block truncate", connection.lifecycle === "removed" && "line-through opacity-60")}>{other.title}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {describe(connection)}
          </span>
        </span>
      </button>
      {connection.locked && <Lock className="mx-1 size-3 text-muted-foreground" aria-label="Edited by a person" />}
      <AppOnly>
        <IconButton
          label="Edit connection"
          size="icon-xs"
          className="opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100"
          onClick={() => setEditing(connection.id)}
        >
          <Pencil />
        </IconButton>
      </AppOnly>
    </li>
  );
}
