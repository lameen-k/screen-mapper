import { ChevronRight, ImageOff, MoreHorizontal, Plus, RefreshCw, Trash2, type LucideIcon } from "lucide-react";
import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/api/client";
import { useChange } from "@/api/queries";
import type { Group, Screen } from "@/api/types";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { groupColor } from "@/lib/colors";
import { flagLabels, screenKinds } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { countFlags, type ScreenFlag, screenFlags } from "@/logic/shots";
import { type GroupSection, sectionByGroup } from "@/logic/tree";
import { ConfirmDialog } from "../shared/confirm-dialog";
import { AddScreenDialog } from "./add-screen-dialog";
import { GroupDialog } from "./group-dialog";
import { useWorkspace } from "./workspace-context";

const flagIcons: Record<ScreenFlag, { icon: LucideIcon; className: string }> = {
  missing: { icon: ImageOff, className: "text-muted-foreground" },
  outdated: { icon: RefreshCw, className: "text-warning" },
  removed: { icon: Trash2, className: "text-destructive" },
};

type Dialog = { kind: "screen"; groupId?: string } | { kind: "group"; group: Group | null } | { kind: "delete"; group: Group };

/** All screens by group, with filters for the ones that need attention. */
export function Sidebar() {
  const { map, target, screens, shots, selected, select } = useWorkspace();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ScreenFlag | null>(null);
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const deleteGroup = useChange(api.deleteGroup);

  const counts = useMemo(() => countFlags(screens, target.id, shots), [screens, target.id, shots]);
  const activeFilter = filter && counts[filter] > 0 ? filter : null;
  const text = useDeferredValue(query).trim().toLowerCase();
  const filtering = text !== "" || activeFilter !== null;
  const sections = useMemo(() => {
    const matching = screens.filter(
      (screen) =>
        (!text || `${screen.title} ${screen.key}`.toLowerCase().includes(text)) &&
        (!activeFilter || screenFlags(screen, target.id, shots).includes(activeFilter)),
    );
    return sectionByGroup(map.groups, matching).filter((section) => !filtering || section.screens.length > 0);
  }, [screens, text, activeFilter, target.id, shots, map.groups, filtering]);

  const toggle = (id: string) =>
    setClosed((previous) => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <nav aria-label="Screens" className="flex w-64 shrink-0 flex-col border-r bg-background">
      <div className="flex items-center gap-1 p-2">
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter screens" aria-label="Filter screens" className="h-7" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-xs" className="size-7" aria-label="Add">
              <Plus />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setDialog({ kind: "screen" })}>Add a screen</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setDialog({ kind: "group", group: null })}>Add a group</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <FilterChips counts={counts} active={activeFilter} onChange={setFilter} />
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {sections.map((section) => (
          <Section
            key={section.id}
            section={section}
            open={filtering || !closed.has(section.id)}
            onToggle={() => toggle(section.id)}
            onDialog={setDialog}
            selectedId={selected?.id}
            onSelect={select}
            flagsOf={(screen) => screenFlags(screen, target.id, shots)}
          />
        ))}
        {filtering && sections.length === 0 && <p className="px-2 py-6 text-center text-muted-foreground">No screens match.</p>}
      </div>
      <AddScreenDialog
        open={dialog?.kind === "screen"}
        groupId={dialog?.kind === "screen" ? dialog.groupId : undefined}
        onOpenChange={() => setDialog(null)}
      />
      {dialog?.kind === "group" && <GroupDialog group={dialog.group} onClose={() => setDialog(null)} />}
      {dialog?.kind === "delete" && (
        <ConfirmDialog
          open
          onOpenChange={() => setDialog(null)}
          title={`Delete the group "${dialog.group.name}"?`}
          action="Delete group"
          onConfirm={() => deleteGroup.mutate(dialog.group.id)}
        >
          Its screens stay in the project, without a group.
        </ConfirmDialog>
      )}
    </nav>
  );
}

interface FilterProps {
  counts: Record<ScreenFlag, number>;
  active: ScreenFlag | null;
  onChange: (flag: ScreenFlag | null) => void;
}

function FilterChips({ counts, active, onChange }: FilterProps) {
  const flags = (Object.keys(flagIcons) as ScreenFlag[]).filter((flag) => counts[flag] > 0);
  if (flags.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1 px-2 pb-2">
      {flags.map((flag) => {
        const { icon: Icon, className } = flagIcons[flag];
        return (
          <button
            key={flag}
            type="button"
            aria-pressed={active === flag}
            onClick={() => onChange(active === flag ? null : flag)}
            className="flex h-6 items-center gap-1.5 rounded-md border px-2 text-xs hover:bg-accent aria-pressed:border-primary aria-pressed:bg-primary/10"
          >
            <Icon className={cn("size-3", className)} />
            {flagLabels[flag]}
            <span className="text-muted-foreground tabular-nums">{counts[flag]}</span>
          </button>
        );
      })}
    </div>
  );
}

interface SectionProps {
  section: GroupSection;
  open: boolean;
  onToggle: () => void;
  onDialog: (dialog: Dialog) => void;
  selectedId?: string;
  onSelect: (id: string) => void;
  flagsOf: (screen: Screen) => ScreenFlag[];
}

function Section({ section, open, onToggle, onDialog, selectedId, onSelect, flagsOf }: SectionProps) {
  const { group, screens } = section;
  return (
    <section className="mt-1.5">
      <div className="group/section flex h-7 items-center rounded-md hover:bg-accent/60">
        <button type="button" aria-expanded={open} onClick={onToggle} className="flex h-full min-w-0 flex-1 items-center gap-1.5 rounded-md px-1 text-left font-medium">
          <ChevronRight className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} />
          <i className="size-2 shrink-0 rounded-[3px]" style={{ background: groupColor(group?.color) }} />
          <span className="truncate">{group?.name ?? "No group"}</span>
          <span className="text-xs font-normal text-muted-foreground tabular-nums">{screens.length}</span>
        </button>
        {group && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`Options for ${group.name}`}
                className="opacity-0 group-hover/section:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem onSelect={() => onDialog({ kind: "screen", groupId: group.id })}>Add a screen</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onDialog({ kind: "group", group })}>Edit group</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => onDialog({ kind: "delete", group })}>
                Delete group
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {open && (
        <ul>
          {screens.map((screen) => (
            <ScreenRow key={screen.id} screen={screen} flags={flagsOf(screen).join()} selected={screen.id === selectedId} onSelect={onSelect} />
          ))}
        </ul>
      )}
    </section>
  );
}

interface RowProps {
  screen: Screen;
  /** Joined with commas, so that an unchanged row is not drawn again. */
  flags: string;
  selected: boolean;
  onSelect: (id: string) => void;
}

const ScreenRow = memo(function ScreenRow({ screen, flags, selected, onSelect }: RowProps) {
  const row = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (selected) row.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  return (
    <li>
      <button
        ref={row}
        type="button"
        aria-current={selected || undefined}
        onClick={() => onSelect(screen.id)}
        className="flex h-7 w-full items-center gap-2 rounded-md pr-2 pl-[30px] text-left text-foreground/85 hover:bg-accent/60 aria-[current]:bg-primary/12 aria-[current]:font-medium aria-[current]:text-foreground"
      >
        <span className={cn("truncate", screen.lifecycle === "removed" && "line-through opacity-60")}>{screen.title}</span>
        {screen.kind !== "screen" && <span className="text-[11px] text-muted-foreground">{screenKinds[screen.kind]}</span>}
        <span className="ml-auto flex shrink-0 gap-1.5">
          {(flags ? (flags.split(",") as ScreenFlag[]) : []).map((flag) => {
            const { icon: Icon, className } = flagIcons[flag];
            return <Icon key={flag} className={cn("size-3", className)} aria-label={flagLabels[flag]} />;
          })}
        </span>
      </button>
    </li>
  );
});
