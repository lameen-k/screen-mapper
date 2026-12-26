import { X } from "lucide-react";
import { useSettings } from "@/api/queries";
import { Button } from "@/components/ui/button";
import { IconButton } from "../shared/icon-button";
import { DownloadProgress } from "./download-progress";
import { UpdateAction, updateText } from "./update-action";
import { useNotice } from "./use-updates";

/** A quiet line about a new version, above the projects. */
export function UpdateBar() {
  const { status, close } = useNotice();
  const releases = useSettings().data?.links.releases;
  if (!status) return null;
  if (status.stage === "downloading") {
    return (
      <section aria-label="New version" className="mb-6 rounded-lg border bg-card px-4 pt-3 pb-4">
        <DownloadProgress status={status} />
      </section>
    );
  }
  return (
    <section aria-label="New version" className="mb-6 rounded-lg border bg-card">
      <div className="flex min-h-12 items-center gap-2 py-2 pr-2 pl-4">
        <div className="min-w-0 flex-1">
          <p className="font-medium" aria-live="polite">
            {updateText(status)}
          </p>
          {status.problem && <p className="text-muted-foreground">The update did not work: {status.problem}</p>}
        </div>
        {status.stage === "idle" && releases && (
          <Button asChild variant="ghost" size="sm">
            <a href={releases} target="_blank" rel="noreferrer">
              What's new
            </a>
          </Button>
        )}
        <UpdateAction status={status} />
        {status.stage === "idle" && !status.problem && (
          <IconButton label="Hide until the next version" onClick={close}>
            <X />
          </IconButton>
        )}
      </div>
    </section>
  );
}
