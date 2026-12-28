import { Check, LoaderCircle, Plus } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { useStatus } from "@/api/queries";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { isDemo } from "@/demo/is-demo";
import { timeAgo } from "@/lib/labels";
import { useStoredState } from "@/lib/use-stored-state";
import { CopyField } from "../shared/copy-field";
import { AgentPicker, OTHER } from "./agent-picker";
import { agentKinds, prompt, setup } from "./agent-setup";
import { useAgentList, useArrival } from "./use-agents";

/** Where the app is once it is installed. The demo has no server for agents. */
const installedAt = "http://127.0.0.1:4747";

/** How to point a coding agent at this server, whether it worked, and what to ask it. */
export function ConnectInstructions({ another = false }: { another?: boolean }) {
  const secured = useStatus().data?.authRequired ?? false;
  const [choice, choose] = useStoredState("screen-mapper:connect", { agent: "claude-code", keepCurrent: false });
  const kind = agentKinds.find(({ id }) => id === choice.agent);
  const { label, value, notes } = setup(kind, `${isDemo ? installedAt : window.location.origin}/mcp`, secured);
  const checkbox = useId();
  return (
    <ol className="grid gap-5">
      <Step number={1} title="Add Screen Mapper to your agent">
        <div className="grid gap-3">
          <AgentPicker value={kind?.id ?? OTHER} onChange={(agent) => choose({ agent })} />
          <CopyField label={label} value={value} />
          {notes.map((note) => (
            <p key={note} className="text-xs text-muted-foreground">
              {note}
            </p>
          ))}
        </div>
      </Step>
      <Step number={2} title="Start a new session of it">
        {isDemo ? (
          <p className="text-muted-foreground">Agents connect to the app, not to this demo. Install it first, and you see here when yours is connected.</p>
        ) : (
          <Arrival another={another} />
        )}
      </Step>
      <Step
        number={3}
        title="Ask it, in your app's folder"
        action={
          <div className="flex items-center gap-1.5">
            <Checkbox
              id={checkbox}
              checked={choice.keepCurrent}
              onCheckedChange={(checked) => choose({ keepCurrent: checked === true })}
            />
            <Label htmlFor={checkbox} className="text-xs">
              Keep the map up to date
            </Label>
          </div>
        }
      >
        <CopyField value={prompt(choice.keepCurrent)} />
      </Step>
    </ol>
  );
}

interface StepProps {
  number: number;
  title: string;
  /** Next to the title. */
  action?: ReactNode;
  children: ReactNode;
}

function Step({ number, title, action, children }: StepProps) {
  return (
    <li className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3 gap-y-2.5">
      <span aria-hidden className="grid size-6 place-items-center rounded-full border bg-secondary text-xs font-semibold">
        {number}
      </span>
      <div className="flex min-h-6 flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        <h3 className="font-medium">{title}</h3>
        {action}
      </div>
      <div className="col-start-2">{children}</div>
    </li>
  );
}

function Arrival({ another }: { another: boolean }) {
  const agent = useArrival(another);
  return (
    <p role="status" className={`flex items-center gap-2 ${agent ? "font-medium" : "text-muted-foreground"}`}>
      {agent ? (
        <Check className="size-4 text-added" />
      ) : (
        <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />
      )}
      {agent ? `${agent.title} is connected` : "Waiting for your agent to connect…"}
    </p>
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
          <DialogDescription className="sr-only">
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
