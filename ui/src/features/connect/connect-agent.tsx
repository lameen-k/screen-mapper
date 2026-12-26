import { Check, LoaderCircle, Plus } from "lucide-react";
import { useState } from "react";
import { useStatus } from "@/api/queries";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { timeAgo } from "@/lib/labels";
import { CopyField } from "../shared/copy-field";
import { useAgentList, useArrival } from "./use-agents";

/** How to point a coding agent at this server, and whether it worked. */
export function ConnectInstructions({ another = false }: { another?: boolean }) {
  const url = `${window.location.origin}/mcp`;
  const secured = useStatus().data?.authRequired;
  const header = secured ? ' --header "Authorization: Bearer <token>"' : "";
  return (
    <div className="grid gap-4">
      <CopyField label="Claude Code" value={`claude mcp add --transport http --scope user screen-mapper ${url}${header}`} />
      <CopyField label="Any other agent, as an HTTP MCP server" value={url} />
      {secured && <p className="text-xs text-muted-foreground">Replace &lt;token&gt; with the access token of this server.</p>}
      <Arrival another={another} />
      <CopyField label="Then ask it" value="Map every screen of this app in Screen Mapper, with screenshots." />
    </div>
  );
}

function Arrival({ another }: { another: boolean }) {
  const agent = useArrival(another);
  return (
    <div role="status" className="flex gap-2.5 rounded-md bg-secondary px-3 py-2.5">
      {agent ? (
        <>
          <Check className="mt-0.5 size-4 shrink-0 text-added" />
          <p className="font-medium">{agent.title} is connected</p>
        </>
      ) : (
        <>
          <LoaderCircle className="mt-0.5 size-4 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none" />
          <div>
            <p className="font-medium">Waiting for an agent…</p>
            <p className="text-muted-foreground">Start a new session of your agent. Most only connect when they start.</p>
          </div>
        </>
      )}
    </div>
  );
}

export function ConnectAgentDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-lg"
        // Focus the dialog, not the first copy button, whose tooltip would open.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
      >
        <Agents />
      </DialogContent>
    </Dialog>
  );
}

function Agents() {
  const { agents, now } = useAgentList({ watch: true });
  // Decided when it opens: the first agent to connect must not take away the steps someone is following.
  const [known] = useState(agents.length > 0);
  const [adding, setAdding] = useState(false);
  if (!known) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Connect an agent</DialogTitle>
          <DialogDescription>
            A coding agent reads your app's code, adds its screens and connections here, and uploads the screenshots.
          </DialogDescription>
        </DialogHeader>
        <ConnectInstructions />
      </>
    );
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>Agents</DialogTitle>
        <DialogDescription>Coding agents that have connected to Screen Mapper.</DialogDescription>
      </DialogHeader>
      <ul aria-label="Agents" className="divide-y rounded-lg border">
        {agents.map((agent) => (
          <li key={agent.name} className="flex items-center gap-3 px-3 py-2.5">
            <span className={`size-2 shrink-0 rounded-full ${agent.working ? "bg-added" : "bg-border"}`} />
            <span className="min-w-0 flex-1 truncate font-medium">{agent.title}</span>
            <span className="shrink-0 text-muted-foreground">
              {agent.working ? "Active now" : `Last active ${timeAgo(agent.lastSeenAt, now)}`}
            </span>
          </li>
        ))}
      </ul>
      {adding ? (
        <section aria-label="Connect another agent" className="grid gap-4 border-t pt-4">
          <h3 className="font-semibold">Connect another agent</h3>
          <ConnectInstructions another />
        </section>
      ) : (
        <Button variant="outline" size="sm" className="justify-self-start" onClick={() => setAdding(true)}>
          <Plus /> Connect another agent
        </Button>
      )}
    </>
  );
}
