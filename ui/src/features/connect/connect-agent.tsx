import { Check, LoaderCircle, Plus } from "lucide-react";
import { useId, useState } from "react";
import { useStatus } from "@/api/queries";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { timeAgo } from "@/lib/labels";
import { useStoredState } from "@/lib/use-stored-state";
import { CopyField } from "../shared/copy-field";
import { agentKinds, prompt } from "./agent-setup";
import { useAgentList, useArrival } from "./use-agents";

/** How to point a coding agent at this server, whether it worked, and what to ask it. */
export function ConnectInstructions({ another = false }: { another?: boolean }) {
  const secured = useStatus().data?.authRequired ?? false;
  const [choice, choose] = useStoredState("screen-mapper:connect", { agent: "claude-code", keepCurrent: false });
  const kind = agentKinds.find(({ id }) => id === choice.agent) ?? agentKinds[0]!;
  const { label, value, hint } = kind.setup(`${window.location.origin}/mcp`, secured);
  const checkbox = useId();
  return (
    <div className="grid min-w-0 gap-4">
      <Tabs value={kind.id} onValueChange={(agent) => choose({ agent })} className="gap-3">
        <TabsList aria-label="Your agent" className="h-auto! w-full flex-wrap">
          {agentKinds.map(({ id, name }) => (
            <TabsTrigger key={id} value={id} className="h-7 flex-auto px-1.5">
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={kind.id} className="grid gap-2">
          <CopyField label={label} value={value} />
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
          {secured && value.includes("<token>") && (
            <p className="text-xs text-muted-foreground">Replace &lt;token&gt; with the access token of this server.</p>
          )}
          {secured && kind.id === "other" && (
            <p className="text-xs text-muted-foreground">
              This server needs its access token, in the header <code>Authorization: Bearer &lt;token&gt;</code>.
            </p>
          )}
        </TabsContent>
      </Tabs>
      <Arrival another={another} />
      <div className="grid gap-2.5">
        <CopyField label="Then ask it, in your app's folder" value={prompt(choice.keepCurrent)} />
        <div className="flex gap-2">
          <Checkbox
            id={checkbox}
            className="mt-0.5"
            checked={choice.keepCurrent}
            onCheckedChange={(checked) => choose({ keepCurrent: checked === true })}
          />
          <div>
            <Label htmlFor={checkbox}>Keep the map up to date</Label>
            <p className="mt-1 text-xs text-muted-foreground">
              Also asks the agent to add a rule to your project, so that later sessions update the map too.
            </p>
          </div>
        </div>
      </div>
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
        className="max-h-[90vh] overflow-y-auto sm:max-w-xl"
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
