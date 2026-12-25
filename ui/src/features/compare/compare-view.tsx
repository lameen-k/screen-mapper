import { ChevronLeft, ChevronRight, EyeOff, RefreshCw } from "lucide-react";
import { type CSSProperties, useEffect, useMemo, useState } from "react";
import type { Screen, Target } from "@/api/types";
import { Button } from "@/components/ui/button";
import { groupColor } from "@/lib/colors";
import { cn } from "@/lib/utils";
import { DEFAULT_STATE, listStates } from "@/logic/shots";
import { sectionByGroup } from "@/logic/tree";
import { isHiddenOn } from "@/logic/view";
import { DeviceIcon } from "../shared/device-icon";
import { IconButton } from "../shared/icon-button";
import { ShotSlot } from "../shared/shot-slot";
import { isBusy } from "../workspace/use-shortcuts";
import { useWorkspace } from "../workspace/workspace-context";

/** One screen on every target, side by side. */
export function CompareView() {
  const { map, selected, select, shots } = useWorkspace();
  const ordered = useMemo(() => sectionByGroup(map.groups, map.screens).flatMap((section) => section.screens), [map.groups, map.screens]);
  const index = Math.max(0, ordered.findIndex((screen) => screen.id === selected?.id));
  const screen = ordered[index];
  const [wantedState, setState] = useState(DEFAULT_STATE);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || isBusy(event.target)) return;
      const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      const next = ordered[index + step];
      if (!step || !next) return;
      event.preventDefault();
      select(next.id);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [ordered, index, select]);

  const group = map.groups.find((item) => item.id === screen.groupId);
  const states = listStates(screen, map.targets.flatMap((target) => shots.states(screen.id, target.id).map((shot) => shot.state)));
  const state = states.some(({ key }) => key === wantedState) ? wantedState : DEFAULT_STATE;

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 px-6 pt-5 pb-4">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold tracking-tight">{screen.title}</h1>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <i className="size-2 rounded-[3px]" style={{ background: groupColor(group?.color) }} />
            {group?.name ?? "No group"}
          </p>
        </div>
        {states.length > 1 && (
          <div role="group" aria-label="State" className="ml-4 flex min-w-0 flex-wrap rounded-lg bg-muted p-0.5">
            {states.map(({ key, title }) => (
              <Button key={key} size="xs" variant="ghost" aria-pressed={key === state} className="aria-pressed:bg-background" onClick={() => setState(key)}>
                {title}
              </Button>
            ))}
          </div>
        )}
        <div className="ml-auto flex items-center gap-1 text-muted-foreground">
          <IconButton label="Previous screen" hint="←" disabled={index === 0} onClick={() => select(ordered[index - 1].id)}>
            <ChevronLeft />
          </IconButton>
          <span className="min-w-14 text-center text-xs tabular-nums">
            {index + 1} of {ordered.length}
          </span>
          <IconButton label="Next screen" hint="→" disabled={index === ordered.length - 1} onClick={() => select(ordered[index + 1].id)}>
            <ChevronRight />
          </IconButton>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-x-auto px-6 pb-6">
        <div className="flex h-full justify-center-safe gap-8 [container-type:size]" style={{ "--height": sharedHeight(map.targets) } as CSSProperties}>
          {map.targets.map((target) => (
            <TargetColumn key={target.id} screen={screen} target={target} state={state} />
          ))}
        </div>
      </div>
    </div>
  );
}

/** The largest height at which all targets fit side by side, but never too small to read. */
function sharedHeight(targets: Target[]): string {
  const widths = targets.reduce((sum, { width, height }) => sum + width / height, 0);
  return `max(300px, min(100cqh - 32px, (100cqw - ${(targets.length - 1) * 32}px) / ${widths.toFixed(4)}))`;
}

function TargetColumn({ screen, target, state }: { screen: Screen; target: Target; state: string }) {
  const { shots } = useWorkspace();
  const shot = shots.get(screen.id, target.id, state);
  const hidden = isHiddenOn(screen, target.id);
  const size = { height: "var(--height)", width: `calc(var(--height) * ${target.width / target.height})` };
  return (
    <section aria-label={target.name} className="shrink-0">
      <h2 className="mb-2.5 flex h-5 items-center gap-1.5 font-medium">
        <DeviceIcon target={target} className="size-3.5 text-muted-foreground" />
        {target.name}
        {shot?.stale && (
          <span className="ml-1 flex items-center gap-1 text-xs font-normal text-warning">
            <RefreshCw className="size-3" /> Outdated
          </span>
        )}
      </h2>
      {hidden ? (
        <div
          className="grid place-content-center justify-items-center gap-2 rounded-xl border border-dashed p-4 text-center text-xs text-muted-foreground"
          style={size}
        >
          <EyeOff className="size-5" strokeWidth={1.5} />
          Not on {target.name}
        </div>
      ) : (
        <ShotSlot screen={screen} target={target} state={state} shot={shot} className={cn(!shot && "border-dashed")} style={size} />
      )}
    </section>
  );
}
