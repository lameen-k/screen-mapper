import { X } from "lucide-react";
import { use, useEffect } from "react";
import { useStatus } from "@/api/queries";
import { IconButton } from "@/features/shared/icon-button";
import { WorkspaceContext } from "@/features/workspace/workspace-context";
import { aboutButtonId } from "./about-button";
import { isNarrow, useAbout } from "./about-store";
import { Install } from "./install";
import { repository } from "./repository";
import "./demo.css";

const links = [
  ["Source code", repository],
  ["Documentation", `${repository}#readme`],
  ["Connecting an agent", `${repository}#connect-your-agent`],
  ["Report a problem", `${repository}/issues`],
  ["Contributing", `${repository}/blob/main/CONTRIBUTING.md`],
];

/** What Screen Mapper is and how to install it, beside the demo. */
export function AboutPanel() {
  const { data: status } = useStatus();
  const workspace = use(WorkspaceContext);
  const { open, setOpen } = useAbout();
  const somethingElse = workspace !== null && (workspace.selected !== null || workspace.historyOpen);
  useEffect(() => {
    if (somethingElse && isNarrow()) useAbout.setState({ open: false });
  }, [somethingElse]);
  if (!open) return null;

  const close = () => {
    setOpen(false);
    document.getElementById(aboutButtonId)?.focus();
  };
  return (
    <aside
      id="about"
      aria-label="About Screen Mapper"
      data-part="about"
      className="flex w-[340px] shrink-0 flex-col gap-5 overflow-y-auto border-r bg-background p-5"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        close();
      }}
    >
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <h1 className="text-base font-semibold">Screen Mapper</h1>
          <IconButton label="Close" className="-mr-1.5" onClick={close}>
            <X />
          </IconButton>
        </div>
        <p>
          Shows the screens of a mobile app as screenshots on one map, joined by arrows for navigation. A coding agent fills in the
          map over MCP, and you can edit everything by hand.
        </p>
        <p className="text-muted-foreground">
          This is the app with a made-up hiking app in it. You can look around, but nothing is saved.
          <span className="md:hidden"> It works better on a computer.</span>
        </p>
      </div>
      <Install />
      <nav aria-label="Project" className="flex flex-col border-t pt-3">
        {links.map(([name, href]) => (
          <a key={name} href={href} target="_blank" rel="noreferrer" className="py-1.5 text-primary underline-offset-3 hover:underline">
            {name}
          </a>
        ))}
      </nav>
      <p className="mt-auto text-xs text-muted-foreground">
        Version {status?.version}, MIT license. It runs on your computer, and your projects are not sent anywhere.
      </p>
    </aside>
  );
}
