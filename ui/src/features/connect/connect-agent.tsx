import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useStatus } from "@/api/queries";
import { CopyField } from "../shared/copy-field";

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
