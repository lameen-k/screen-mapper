import { toast } from "sonner";
import { api, type ShotPlace } from "@/api/client";
import { useChange } from "@/api/queries";
import { useWorkspace } from "../workspace/workspace-context";

const accepted = ["image/png", "image/jpeg", "image/webp"];
export const acceptedImages = accepted.join(",");
const MAX_BYTES = 25 * 1024 * 1024;

/** Uploads a screenshot for a place. A person's upload counts as up to date with the screen's current source. */
export function useUploadShot() {
  const { project, screensById } = useWorkspace();
  const { mutate, isPending } = useChange(({ place, file }: { place: ShotPlace; file: File }) =>
    api.putShot(project, { ...place, sourceHash: screensById.get(place.screenId)?.sourceHash ?? undefined }, file),
  );
  const upload = (place: ShotPlace, file: File | undefined) => {
    if (!file) return;
    if (!accepted.includes(file.type)) toast.error("Screenshots must be PNG, JPEG or WebP images.");
    else if (file.size > MAX_BYTES) toast.error("That image is larger than 25 MB.");
    else mutate({ place, file });
  };
  return { upload, isPending };
}
