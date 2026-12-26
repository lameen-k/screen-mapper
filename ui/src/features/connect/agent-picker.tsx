import { Check, ChevronsUpDown } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { agentKinds } from "./agent-setup";

export const OTHER = "other";

/** A list of agents to search in. It ends with a choice for every other agent. */
export function AgentPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const item = (id: string, name: string, keywords: string[] = [], always = false) => (
    <CommandItem
      key={id}
      value={name}
      keywords={keywords}
      forceMount={always}
      onSelect={() => {
        onChange(id);
        setOpen(false);
      }}
    >
      {name}
      {id === value && <Check className="ml-auto" />}
    </CommandItem>
  );
  return (
    // `modal`, because the list could not be scrolled inside a dialog otherwise.
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button variant="outline" role="combobox" aria-expanded={open} aria-label="Your agent" className="w-full justify-between">
          {agentKinds.find(({ id }) => id === value)?.name ?? "Another agent"}
          <ChevronsUpDown className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) p-0">
        <Command>
          <CommandInput placeholder="Search agents…" />
          <CommandList className="max-h-64">
            <CommandGroup>{agentKinds.map(({ id, name, alsoKnownAs }) => item(id, name, alsoKnownAs))}</CommandGroup>
            <CommandSeparator alwaysRender />
            <CommandGroup forceMount>{item(OTHER, "Another agent", [], true)}</CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
