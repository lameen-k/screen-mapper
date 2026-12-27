import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/features/shared/logo";
import { useWorkspace } from "@/features/workspace/workspace-context";
import { isNarrow, useAbout } from "./about-store";

export const aboutButtonId = "about-button";

/** Opens and closes the panel below it. It stays in the same place, so that a second click undoes the first. */
export function AboutButton() {
  const { select, setHistoryOpen } = useWorkspace();
  const { open, setOpen } = useAbout();
  const toggle = () => {
    if (!open && isNarrow()) {
      select(null);
      setHistoryOpen(false);
    }
    setOpen(!open);
  };
  return (
    <div className="mr-1.5 flex shrink-0 items-center gap-2 pl-1.5">
      <Logo className="size-5 shrink-0" />
      <span className="font-semibold max-xl:hidden">Screen Mapper</span>
      <Button id={aboutButtonId} size="xs" variant={open ? "secondary" : "default"} aria-expanded={open} aria-controls="about" onClick={toggle}>
        <Download /> Install
      </Button>
    </div>
  );
}
