import { Braces, FileArchive, FileImage, Globe, Share } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/api/client";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AppOnly } from "@/demo/app-only";
import { exportProject } from "@/lib/export-project";
import { IconButton } from "../shared/icon-button";
import { useWorkspace } from "../workspace/workspace-context";
import { download, makeImage, makePage } from "./make-files";

/** Saves the map as a file to send to someone. */
export function ShareMenu() {
  const { map: whole, project, target, display, screens, flow, mode } = useWorkspace();
  // The file shows what the canvas shows.
  const map = { ...whole, screens: flow.screens, connections: flow.connections };
  const save = (name: string, make: () => Promise<Blob>) =>
    toast.promise(
      make().then((blob) => download(blob, name)),
      { loading: `Preparing ${name}…`, success: `Saved ${name}`, error: (error: Error) => `Could not make the file. ${error.message}` },
    );
  const name = `${project}-${target.key}`;
  const dark = () => document.documentElement.classList.contains("dark");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton label="Share" disabled={screens.length === 0}>
          <Share />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuLabel>The {mode === "simple" ? "simplified " : ""}flow on {target.name}</DropdownMenuLabel>
        <Choice icon={<Globe />} title="Web page" onSelect={() => save(`${name}.html`, () => makePage({ map, target, display }))}>
          One file to send. Opens in any browser, without notes, routes and source files.
        </Choice>
        <Choice icon={<FileImage />} title="Image" onSelect={() => save(`${name}.png`, () => makeImage({ map, target, display, dark: dark() }))}>
          The whole flow as a PNG.
        </Choice>
        <DropdownMenuLabel>All targets</DropdownMenuLabel>
        <Choice
          icon={<Braces />}
          title="Map as JSON"
          onSelect={() =>
            save(`${project}.json`, async () => new Blob([JSON.stringify(await api.exportMap(project), null, 2)], { type: "application/json" }))
          }
        >
          Screens and connections, to keep with the code. No images.
        </Choice>
        <AppOnly>
          <Choice icon={<FileArchive />} title="Project file" onSelect={() => exportProject(project)}>
            Everything, with screenshots and notes. For a backup, or to import on another computer.
          </Choice>
        </AppOnly>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Choice({ icon, title, children, onSelect }: { icon: React.ReactNode; title: string; children: string; onSelect: () => void }) {
  return (
    <DropdownMenuItem onSelect={onSelect} className="items-start">
      <span className="mt-0.5">{icon}</span>
      <span>
        <span className="block font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{children}</span>
      </span>
    </DropdownMenuItem>
  );
}
