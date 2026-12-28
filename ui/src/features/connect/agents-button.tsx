import { Plug } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { IconButton } from "../shared/icon-button";
import { ConnectAgentDialog } from "./connect-agent";
import { useAgentList } from "./use-agents";

/** Opens the agents. Shows a dot while one is working. */
export function AgentsButton({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const { agents } = useAgentList();
  const working = agents.filter((agent) => agent.working).map((agent) => agent.title);
  const name = agents.length === 0 ? "Connect an agent" : "Agents";
  const label = working.length > 0 ? `${name}. Active now: ${working.join(", ")}` : name;
  const icon = (
    <span className="relative">
      <Plug />
      {working.length > 0 && <span className="absolute -top-1 -right-1 size-2 rounded-full bg-added ring-2 ring-background" />}
    </span>
  );
  return (
    <>
      {compact ? (
        <IconButton label={label} onClick={() => setOpen(true)}>
          {icon}
        </IconButton>
      ) : (
        <Button variant="ghost" size="sm" aria-label={label} onClick={() => setOpen(true)}>
          {icon} {name}
        </Button>
      )}
      <ConnectAgentDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
