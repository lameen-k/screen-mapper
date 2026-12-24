import { LayoutGrid, Route, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import type { ScreenPosition } from "@/api/types";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useWorkspace } from "../workspace/workspace-context";
import { PathFinder } from "./path-finder";

export function CanvasToolbar({ onTidy }: { onTidy: (positions: ScreenPosition[]) => void }) {
  const { map, display, setDisplay, selected, route, setRoute } = useWorkspace();
  const [finding, setFinding] = useState(false);
  const placed = map.screens.filter((screen) => screen.x !== null);
  const tidy = (ids: string[]) => onTidy(ids.map((screenId) => ({ screenId, x: null, y: null })));
  const close = () => {
    setFinding(false);
    setRoute(null);
  };

  return (
    <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-2">
      <div className="flex items-center rounded-lg border bg-background p-0.5">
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
              disabled={!selected || selected.x === null}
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
