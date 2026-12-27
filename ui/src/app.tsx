import { useLiveUpdates, useStatus } from "@/api/queries";
import { Button } from "@/components/ui/button";
import { DemoBar } from "@/demo/demo-bar";
import { isDemo } from "@/demo/is-demo";
import { HomePage } from "@/features/home/home-page";
import { LoginPage } from "@/features/home/login-page";
import { SettingsPage } from "@/features/settings/settings-page";
import { WorkspacePage } from "@/features/workspace/workspace-page";
import { useLocation } from "@/lib/router";
import { useNewVersion } from "@/lib/use-new-version";
import { parseWorkspaceUrl } from "@/lib/workspace-url";

export function App() {
  const { data: status, error, refetch } = useStatus();
  if (error && !status) {
    return (
      <main className="grid h-full place-content-center justify-items-center gap-3 text-center">
        <h1 className="text-base font-semibold">Screen Mapper is not answering</h1>
        <p className="text-muted-foreground">{error.message}</p>
        <Button size="sm" onClick={() => void refetch()}>
          Try again
        </Button>
      </main>
    );
  }
  if (!status) return null;
  if (status.authRequired && !status.authenticated) return <LoginPage />;
  return <Pages version={status.version} />;
}

function Pages({ version }: { version: string }) {
  useLiveUpdates();
  useNewVersion(version);
  const { path, params } = useLocation();
  if (isDemo) {
    const url = parseWorkspaceUrl(path, params) ?? { project: "trailhead", view: "flow" };
    return (
      <div className="demo flex h-full flex-col">
        <DemoBar />
        <div className="min-h-0 flex-1">
          <WorkspacePage key={url.project} url={url} />
        </div>
      </div>
    );
  }
  if (path === "/settings") return <SettingsPage />;
  const url = parseWorkspaceUrl(path, params);
  return url ? <WorkspacePage key={url.project} url={url} /> : <HomePage />;
}
