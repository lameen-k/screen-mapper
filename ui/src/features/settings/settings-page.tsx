import { ArrowLeft, FolderOpen, FolderSync } from "lucide-react";
import type { ReactNode } from "react";
import { api } from "@/api/client";
import { useChange, useChangeDataFolder, useSettings } from "@/api/queries";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { appOnly } from "@/demo/app-only";
import { goBack } from "@/lib/router";
import { setTheme, type Theme, useTheme } from "@/lib/theme";
import { CopyField } from "../shared/copy-field";
import { IconButton } from "../shared/icon-button";
import { OptionSelect } from "../shared/option-select";
import { About } from "./about";

const themes: Record<Theme, string> = { light: "Light", dark: "Dark", system: "Same as the system" };

export function SettingsPage() {
  const theme = useTheme();
  return (
    <div className="flex h-full flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b px-4">
        <IconButton label="Back" onClick={goBack}>
          <ArrowLeft />
        </IconButton>
        <h1 className="font-semibold">Settings</h1>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid max-w-2xl gap-5 px-6 py-8">
          <Section title="Appearance">
            <div className="flex items-center justify-between gap-4">
              <span>Theme</span>
              <div className="w-48">
                <OptionSelect label="Theme" value={theme} options={themes} onChange={setTheme} />
              </div>
            </div>
          </Section>
          <Section title="Your data">
            <DataFolder />
          </Section>
          <Section title="Advanced">
            <OtherFolder />
          </Section>
          <Section title="About">
            <About />
          </Section>
        </div>
      </main>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-xl border bg-card p-5">
      <h2 className="mb-4 font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function DataFolder() {
  const { data: settings, error, refetch } = useSettings();
  const open = useChange(api.openDataFolder);
  if (error) {
    return (
      <div className="grid justify-items-start gap-3">
        <p className="text-muted-foreground">{error.message}</p>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (!settings) return <Skeleton className="h-24" />;
  return (
    <div className="grid gap-4">
      <p className="text-muted-foreground">
        All projects and their screenshots are in one folder. To back up everything, quit Screen Mapper and copy it. Do
        not change the files inside.
      </p>
      <CopyField label="Data folder" value={settings.dataFolder} />
      {settings.canOpenDataFolder && (
        <Button variant="outline" size="sm" className="justify-self-start" disabled={open.isPending} onClick={() => open.mutate(undefined)} {...appOnly}>
          <FolderOpen /> Open data folder
        </Button>
      )}
    </div>
  );
}

function OtherFolder() {
  const { data: settings } = useSettings();
  const change = useChangeDataFolder();
  if (!settings) return <Skeleton className="h-16" />;
  if (!settings.canChangeDataFolder) {
    return (
      <p className="text-muted-foreground">
        To keep your data in another folder, start Screen Mapper with <code className="font-mono text-xs">SCREEN_MAPPER_DATA</code>{" "}
        set to it.
      </p>
    );
  }
  return (
    <div className="grid gap-4">
      <p className="text-muted-foreground">
        You can keep your data in another folder, such as one on another disk. Choose one that is always connected, and
        not one that is on a network or synced by iCloud or Dropbox.
      </p>
      <Button variant="outline" size="sm" className="justify-self-start" disabled={change.isPending} onClick={() => change.mutate()} {...appOnly}>
        <FolderSync /> {change.isPending ? "Changing data folder…" : "Change data folder…"}
      </Button>
    </div>
  );
}
