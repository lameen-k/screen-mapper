import { HistoryPanel } from "../history/history-panel";
import { Sidebar } from "./sidebar";
import { useWorkspace } from "./workspace-context";

/** The list of screens or the history, above the small map that the canvas draws into `minimapRef`. */
export function LeftColumn({ minimapRef }: { minimapRef: (element: HTMLDivElement | null) => void }) {
  const { historyOpen } = useWorkspace();
  return (
    <div className="flex w-64 shrink-0 flex-col border-r bg-background">
      {historyOpen ? <HistoryPanel /> : <Sidebar />}
      <div ref={minimapRef} className="border-t empty:hidden [@media(max-height:560px)]:hidden" />
    </div>
  );
}
