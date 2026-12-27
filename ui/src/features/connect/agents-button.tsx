import { Plug } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAbout } from "@/demo/about-store";
import { isDemo } from "@/demo/is-demo";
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
  const show = () => {
    if (!isDemo) return setOpen(true);
    toast("Your coding agent connects to the app and makes the map from your code", {
      id: "demo-agents",
      duration: 8000,
      action: { label: "Install", onClick: () => useAbout.getState().setOpen(true) },
    });
  };
  const icon = (
    <span className="relative">
      <Plug />
      {working.length > 0 && <span className="absolute -top-1 -right-1 size-2 rounded-full bg-added ring-2 ring-background" />}
    </span>
  );
  return (
    <>
      {compact ? (
        <IconButton label={label} onClick={show}>
          {icon}
        </IconButton>
      ) : (
        <Button variant="ghost" size="sm" aria-label={label} onClick={show}>
          {icon} {name}
        </Button>
      )}
      <ConnectAgentDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
