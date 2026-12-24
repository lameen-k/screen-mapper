import { type LucideIcon, Minus, Pencil, Plus } from "lucide-react";
import type { ChangeAction } from "@/api/types";
import { cn } from "@/lib/utils";

const marks: Record<ChangeAction, { icon: LucideIcon; label: string; className: string }> = {
  added: { icon: Plus, label: "Added", className: "bg-added" },
  changed: { icon: Pencil, label: "Changed", className: "bg-changed" },
  removed: { icon: Minus, label: "Removed", className: "bg-removed" },
};

/** A symbol and a colour for what happened, the same in the list, the legend and on the canvas. */
export function ChangeMark({ action, className }: { action: ChangeAction; className?: string }) {
  const { icon: Icon, label, className: color } = marks[action];
  return (
    <span className={cn("inline-grid size-4 shrink-0 place-items-center rounded-full text-white", color, className)}>
      <Icon aria-label={label} className="size-[65%]" strokeWidth={3} />
    </span>
  );
}

export const markLabel = (action: ChangeAction) => marks[action].label;
