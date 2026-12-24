import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { groupColor } from "@/lib/colors";
import { screenKinds } from "@/lib/labels";
import { searchScore } from "@/logic/search";
import { shotUrl } from "@/logic/shots";
import { sectionByGroup } from "@/logic/tree";
import { useWorkspace } from "./workspace-context";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Finds a screen by title, key, route or description, and goes there. */
export function SearchDialog({ open, onOpenChange }: Props) {
  const { map, target, screens, shots, select } = useWorkspace();
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Search screens" description="Find a screen and go to it" className="sm:max-w-xl" filter={(_, query, fields) => searchScore(query, fields ?? [])}>
      <CommandInput placeholder="Search screens by name, route or description" />
      <CommandList className="max-h-[420px]">
        <CommandEmpty>No screen found.</CommandEmpty>
        {sectionByGroup(map.groups, screens)
          .filter((section) => section.screens.length > 0)
          .map(({ id, group, screens: list }) => (
            <CommandGroup key={id} heading={group?.name ?? "No group"}>
              {list.map((screen) => {
                const shot = shots.get(screen.id, target.id);
                return (
                  <CommandItem
                    key={screen.id}
                    value={screen.id}
                    keywords={[screen.title, screen.key, screen.route, screen.description, group?.name ?? ""]}
                    onSelect={() => {
                      select(screen.id);
                      onOpenChange(false);
                    }}
                  >
                    <span className="h-9 w-6 shrink-0 overflow-hidden rounded-[4px] border bg-muted">
                      {shot && <img src={shotUrl(shot, "thumb")} alt="" loading="lazy" className="size-full object-cover object-top" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 font-medium">
                        {screen.title}
                        <i className="size-1.5 rounded-full" style={{ background: groupColor(group?.color) }} />
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">{screen.description || screen.key}</span>
                    </span>
                    {screen.kind !== "screen" && <span className="text-xs text-muted-foreground">{screenKinds[screen.kind]}</span>}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          ))}
      </CommandList>
    </CommandDialog>
  );
}
