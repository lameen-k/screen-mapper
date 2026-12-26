import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";
import { useCheckDaily, useCheckForUpdates, useSettings, useStatus, useUpdates } from "@/api/queries";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { UpdateAction, updateText } from "../updates/update-action";

/** Which version this is, and where to find the project. */
export function About() {
  const version = useStatus().data?.version;
  const { data: settings } = useSettings();
  if (!settings) return <Skeleton className="h-20" />;
  const { links } = settings;
  return (
    <div className="grid gap-4">
      <p className="text-muted-foreground">Screen Mapper {version}. Free and open source, with the MIT license.</p>
      <div className="flex flex-wrap gap-2">
        <OutsideLink href={links.project}>
          <GitHubMark /> GitHub
        </OutsideLink>
        <OutsideLink href={links.reportProblem}>Report a problem</OutsideLink>
        <OutsideLink href={links.releases}>What's new</OutsideLink>
        {links.licenses && <OutsideLink href={links.licenses}>Licenses</OutsideLink>}
      </div>
      <Updates />
    </div>
  );
}

function Updates() {
  const { data: status } = useUpdates();
  const check = useCheckForUpdates();
  const daily = useCheckDaily();
  if (!status?.canCheck) return null;
  return (
    <div className="grid gap-4 border-t pt-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p aria-live="polite">{status.available ? updateText(status) : check.isSuccess ? "You are up to date" : "New versions"}</p>
          {status.problem && <p className="text-muted-foreground">The update did not work: {status.problem}</p>}
        </div>
        {status.available ? (
          <UpdateAction status={status} />
        ) : (
          <Button variant="outline" size="sm" disabled={check.isPending} onClick={() => check.mutate()}>
            {check.isPending ? "Checking…" : "Check now"}
          </Button>
        )}
      </div>
      <div className="flex items-center justify-between gap-4">
        <div>
          <Label htmlFor="check-daily">Check once a day</Label>
          <p className="mt-1 text-xs text-muted-foreground">Asks GitHub for the newest version. Nothing about you or your projects is sent.</p>
        </div>
        <Switch id="check-daily" checked={status.daily} disabled={daily.isPending} onCheckedChange={(on) => daily.mutate(on)} />
      </div>
    </div>
  );
}

/** Opens in the browser. The desktop app sends every new window there. */
function OutsideLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Button asChild variant="outline" size="sm">
      <a href={href} target="_blank" rel="noreferrer">
        {children}
        <ArrowUpRight className="text-muted-foreground" />
      </a>
    </Button>
  );
}

/** Lucide has no logos of companies. */
function GitHubMark() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}
