import { useState } from "react";
import { useInstallUpdate, useRestartUpdate } from "@/api/queries";
import type { UpdateStatus } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CopyField } from "../shared/copy-field";

/** The button that gets the new version, in the way this copy of Screen Mapper can. */
export function UpdateAction({ status }: { status: UpdateStatus }) {
  const install = useInstallUpdate();
  const restart = useRestartUpdate();
  if (status.stage === "downloading") return null;
  if (status.stage === "ready") {
    return (
      <Button size="sm" disabled={restart.isPending} onClick={() => restart.mutate()}>
        Restart now
      </Button>
    );
  }
  if (status.how === "install") {
    return (
      <Button size="sm" disabled={install.isPending} onClick={() => install.mutate()}>
        {status.problem ? "Try again" : "Update"}
      </Button>
    );
  }
  if (status.how === "docker" && status.image) return <DockerSteps image={status.image} />;
  return (
    <Button asChild size="sm">
      <a href={status.download} target="_blank" rel="noreferrer">
        Download
      </a>
    </Button>
  );
}

function DockerSteps({ image }: { image: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        How to update
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Update Screen Mapper in Docker</DialogTitle>
            <DialogDescription>
              On the server, get the new image. Then remove the container and start it again the way you did the first
              time, with the same volume for <code className="font-mono text-xs">/data</code>. Your projects are in that volume.
            </DialogDescription>
          </DialogHeader>
          <CopyField label="Get the new image" value={`docker pull ${image}`} />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** What is going on, in one line. */
export function updateText({ available, stage, percent, how }: UpdateStatus) {
  if (stage === "downloading") return `Downloading version ${available}… ${percent}%`;
  if (stage === "ready") return `Version ${available} is ready`;
  const hint = how === "download" ? ". Download it and replace the one you have" : "";
  return `Version ${available} is available${hint}`;
}
