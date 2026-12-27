import { LayoutGrid, Route, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";
import type { ScreenPosition } from "@/api/types";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { type FlowMode, mainScreens } from "@/logic/simplify";
import { useWorkspace } from "../workspace/workspace-context";
import { PathFinder } from "./path-finder";

const modes: Record<FlowMode, { label: string; hint: string }> = {
  simple: { label: "Simplified", hint: "Only main screens. Sheets and dialogs are tucked into the screen they belong to" },
  full: { label: "Detailed", hint: "Every screen, sheet and dialog" },
};

export function CanvasToolbar({ onTidy }: { onTidy: (positions: Omit<ScreenPosition, "simplified">[]) => void }) {
  const { screens, flow, mode, setMode, display, setDisplay, selected, route, setRoute } = useWorkspace();
  const [finding, setFinding] = useState(false);
  const canSimplify = useMemo(() => mainScreens(screens).size < screens.length, [screens]);
  const placed = flow.screens.filter((screen) => screen.x !== null);
  const tidy = (ids: string[]) => onTidy(ids.map((screenId) => ({ screenId, x: null, y: null })));
  const close = () => {
    setFinding(false);
    setRoute(null);
  };

  return (
    <div data-part="canvas-tools" className="absolute top-3 right-3 z-10 flex flex-col items-end gap-2">
      <div className="flex items-center rounded-lg border bg-background p-0.5">
        {canSimplify && (
          <div role="group" aria-label="How much to show" className="mr-1 flex border-r pr-1">
            {(Object.keys(modes) as FlowMode[]).map((name) => (
              <Button
                key={name}
                variant="ghost"
                size="sm"
                aria-pressed={mode === name}
                title={modes[name].hint}
                className="text-muted-foreground aria-pressed:bg-accent aria-pressed:text-foreground"
                onClick={() => setMode(name)}
              >
                {modes[name].label}
              </Button>
            ))}
          </div>
        )}
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={finding}
          className="aria-pressed:bg-accent"
          onClick={() => (finding || route ? close() : setFinding(true))}
        >
          <Route /> Find a path
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" disabled={placed.length === 0}>
              <LayoutGrid /> Tidy up
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              disabled={!placed.some((screen) => screen.id === selected?.id)}
              onSelect={() => selected && tidy([selected.id])}
            >
              Selected screen
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => tidy(placed.map((screen) => screen.id))}>
              All {placed.length} moved screens
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm">
              <SlidersHorizontal /> Display
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel>Arrows</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={display.arrows} onValueChange={(arrows) => setDisplay({ arrows: arrows as "main" | "all" })}>
              <DropdownMenuRadioItem value="main" className="items-start" onSelect={(event) => event.preventDefault()}>
                <span>
                  Main arrows
                  <span className="block text-xs text-muted-foreground">Select a screen to see its others</span>
                </span>
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="all" onSelect={(event) => event.preventDefault()}>
                All arrows
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Show on the map</DropdownMenuLabel>
            <DropdownMenuCheckboxItem
              checked={display.showBack}
              onCheckedChange={(showBack) => setDisplay({ showBack })}
              onSelect={(event) => event.preventDefault()}
            >
              Back connections
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={display.showTabs}
              onCheckedChange={(showTabs) => setDisplay({ showTabs })}
              onSelect={(event) => event.preventDefault()}
            >
              Tab switches
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={display.showHidden}
              onCheckedChange={(showHidden) => setDisplay({ showHidden })}
              onSelect={(event) => event.preventDefault()}
            >
              Hidden on this target
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {(finding || route) && <PathFinder onClose={close} />}
    </div>
  );
}
