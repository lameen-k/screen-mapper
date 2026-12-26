import { useStoredState } from "@/lib/use-stored-state";
import { useUpdates } from "@/api/queries";
import type { UpdateStatus } from "@/api/types";

/** The new version, unless the person closed the notice about it. Shared by every place that shows it. */
export function useNotice() {
  const { data: status } = useUpdates();
  const [closed, setClosed] = useStoredState("screen-mapper:closed-update", { version: "" });
  const busy = status !== undefined && status.stage !== "idle";
  const shown: UpdateStatus | null =
    status?.available && (busy || status.problem || status.available !== closed.version) ? status : null;
  return { status: shown, close: () => status?.available && setClosed({ version: status.available }) };
}
