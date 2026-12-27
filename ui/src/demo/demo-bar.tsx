import { Button } from "@/components/ui/button";
import { getTheApp } from "./is-demo";
import "./demo.css";

/** Says what this page is, and where to get the real thing. */
export function DemoBar() {
  return (
    <aside aria-label="About this demo" className="flex shrink-0 items-center justify-center gap-3 border-b bg-primary/8 px-3 py-1.5">
      <p>
        <strong className="font-semibold">Demo</strong> with a made-up hiking app. Look around: nothing you do here is saved.
        <span className="md:hidden"> Best on a computer.</span>
      </p>
      <Button asChild size="xs" className="shrink-0">
        <a href={getTheApp} target="_blank" rel="noreferrer">
          Get Screen Mapper
        </a>
      </Button>
    </aside>
  );
}
