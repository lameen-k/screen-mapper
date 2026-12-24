import { ImageOff } from "lucide-react";
import { groupColor } from "@/lib/colors";
import { flagLabels, screenKinds } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { screenFlags, shotUrl } from "@/logic/shots";
import type { TreeNode } from "@/logic/tree";
import { useWorkspace } from "../workspace/workspace-context";

/** A screen, and below it everything it contains, joined by guide lines. */
export function TreeRows({ node, thumbnails }: { node: TreeNode; thumbnails: boolean }) {
  const { map, target, shots, selected, select } = useWorkspace();
  const { screen, children } = node;
  const shot = shots.get(screen.id, target.id);
  const group = map.groups.find((item) => item.id === screen.groupId);
  const flags = screenFlags(screen, target.id, shots);
  return (
    <div>
      <button
        type="button"
        aria-current={screen.id === selected?.id || undefined}
        onClick={() => select(screen.id)}
        className={cn(
          "flex w-full items-center gap-2.5 rounded-lg px-1.5 text-left hover:bg-accent aria-[current]:bg-primary/12 aria-[current]:ring-1 aria-[current]:ring-primary/50",
          thumbnails ? "min-h-13 py-1" : "h-7",
        )}
      >
        {thumbnails && (
          <span className="grid h-11 shrink-0 place-items-center overflow-hidden rounded-[5px] border bg-muted" style={{ aspectRatio: `${target.width} / ${target.height}` }}>
            {shot ? (
              <img src={shotUrl(shot, "thumb")} alt="" loading="lazy" className="size-full object-cover object-top" />
            ) : (
              <ImageOff className="size-3 text-muted-foreground" />
            )}
          </span>
        )}
        <i className="size-2 shrink-0 rounded-[3px]" style={{ background: groupColor(group?.color) }} title={group?.name} />
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate font-medium", screen.lifecycle === "removed" && "line-through opacity-60")}>{screen.title}</span>
          {thumbnails && flags.length > 0 && (
            <span className="block truncate text-xs text-warning">{flags.map((flag) => flagLabels[flag]).join(", ")}</span>
          )}
        </span>
        {(screen.isEntry || screen.kind !== "screen") && (
          <span className="text-[11px] text-muted-foreground">{screen.isEntry ? "Start" : screenKinds[screen.kind]}</span>
        )}
      </button>
      {children.length > 0 && (
        <ul className={cn("border-l pl-2.5", thumbnails ? "ml-[19px]" : "ml-[9px]")}>
          {children.map((child) => (
            <li key={child.screen.id}>
              <TreeRows node={child} thumbnails={thumbnails} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
