import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useStatus } from "@/api/queries";
import { IconButton } from "../shared/icon-button";

/** How to point a coding agent at this server. */
export function ConnectInstructions() {
  const url = `${window.location.origin}/mcp`;
  const secured = useStatus().data?.authRequired;
  const header = secured ? ' --header "Authorization: Bearer <token>"' : "";
  return (
    <div className="grid gap-4">
      <CopyField label="Claude Code" value={`claude mcp add --transport http screen-mapper ${url}${header}`} />
      <CopyField label="Any other agent, as an HTTP MCP server" value={url} />
      <CopyField label="Then ask it" value="Map every screen of this app in Screen Mapper, with screenshots." />
      {secured && <p className="text-xs text-muted-foreground">Replace &lt;token&gt; with the access token of this server.</p>}
    </div>
  );
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = () =>
    navigator.clipboard.writeText(value).then(
      () => setCopied(true),
      () => toast.error("Could not copy. Select the text and copy it yourself."),
    );
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-muted-foreground">{label}</p>
      <div className="flex items-start gap-1 rounded-md border bg-muted/60 py-1 pr-1 pl-3">
        <code className="min-w-0 flex-1 py-1 font-mono text-xs break-words select-all">{value}</code>
        <IconButton label={copied ? "Copied" : "Copy"} size="icon-xs" onClick={() => void copy()}>
          {copied ? <Check /> : <Copy />}
        </IconButton>
      </div>
    </div>
  );
}

export function ConnectAgentDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-lg"
        // Focus the dialog, not the first copy button, whose tooltip would open.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Connect an agent</DialogTitle>
          <DialogDescription>
            A coding agent reads your app's code, adds its screens and connections here, and uploads the screenshots.
          </DialogDescription>
        </DialogHeader>
        <ConnectInstructions />
      </DialogContent>
    </Dialog>
  );
}
