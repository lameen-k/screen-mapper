import { Download } from "lucide-react";
import { use } from "react";
import { Button } from "@/components/ui/button";
import { WorkspaceContext } from "@/features/workspace/workspace-context";
import { isNarrow, useAbout } from "./about-store";

export const aboutButtonId = "about-button";

/** Opens and closes the panel below it. It stays in the same place, so that a second click undoes the first. */
export function AboutButton() {
  const workspace = use(WorkspaceContext);
  const { open, setOpen } = useAbout();
  const toggle = () => {
    if (!open && isNarrow()) {
      workspace?.select(null);
      workspace?.setHistoryOpen(false);
    }
    setOpen(!open);
  };
  return (
    <Button
      id={aboutButtonId}
      size="xs"
      variant={open ? "secondary" : "default"}
      aria-expanded={open}
      aria-controls="about"
      className="mx-1"
      onClick={toggle}
    >
      <Download /> Install
    </Button>
  );
}
