import { Sidebar } from "./sidebar";

/** The list of screens, above the small map that the canvas draws into `minimapRef`. */
export function LeftColumn({ minimapRef }: { minimapRef: (element: HTMLDivElement | null) => void }) {
  return (
    <div data-part="screens" className="flex w-64 shrink-0 flex-col border-r bg-background">
      <Sidebar />
      <div ref={minimapRef} className="border-t empty:hidden [@media(max-height:560px)]:hidden" />
    </div>
  );
}
