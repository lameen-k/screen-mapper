import { ChevronsUpDown } from "lucide-react";
import { useState } from "react";
import type { Screen } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { groupColor } from "@/lib/colors";
import { cn } from "@/lib/utils";
import { searchScore } from "@/logic/search";
import { sectionByGroup } from "@/logic/tree";
import { useWorkspace } from "../workspace/workspace-context";

interface Props {
  label: string;
  value: string | null;
  onChange: (screenId: string) => void;
  /** Adds a choice that clears the value, with this text. */
  none?: string;
  /** Screens that cannot be chosen. */
  exclude?: (screen: Screen) => boolean;
  className?: string;
}

/** Searchable choice of a screen, listed by group. */
export function ScreenPicker({ label, value, onChange, none, exclude, className }: Props) {
  const { map } = useWorkspace();
  const [open, setOpen] = useState(false);
  const current = map.screens.find((screen) => screen.id === value);
  const sections = sectionByGroup(map.groups, map.screens.filter((screen) => !exclude?.(screen)));
  const choose = (id: string) => {
    onChange(id);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" role="combobox" aria-label={label} aria-expanded={open} className={cn("w-full justify-between px-2.5 font-normal", className)}>
          <span className={cn("truncate", !current && "text-muted-foreground")}>{current?.title ?? none ?? "Choose a screen"}</span>
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-0" align="start">
        <Command filter={(_, query, fields) => searchScore(query, fields ?? [])}>
          <CommandInput placeholder="Search screens" />
          <CommandList>
            <CommandEmpty>No screen found.</CommandEmpty>
            {none && <CommandItem value="none" onSelect={() => choose("")}>{none}</CommandItem>}
            {sections.map(({ id, group, screens }) => (
              <CommandGroup key={id} heading={group?.name ?? "No group"}>
                {screens.map((screen) => (
                  <CommandItem key={screen.id} value={screen.id} keywords={[screen.title, screen.key]} onSelect={() => choose(screen.id)}>
                    <i className="size-2 rounded-full" style={{ background: groupColor(group?.color) }} />
                    {screen.title}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
