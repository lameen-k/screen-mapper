import { useMemo } from "react";
import { useStoredState } from "@/lib/use-stored-state";
import { buildTree, countTree, type TreeNode } from "@/logic/tree";
import { Switch } from "@/components/ui/switch";
import { useWorkspace } from "../workspace/workspace-context";
import { TreeRows } from "./tree-rows";

/** What contains what, from the parent of each screen. */
export function SiteMapView() {
  const { screens } = useWorkspace();
  const [{ thumbnails }, setOptions] = useStoredState("screen-mapper:site-map", { thumbnails: true });
  const roots = useMemo(() => buildTree(screens), [screens]);

  return (
    <div className="h-full overflow-y-auto px-6 py-5">
      <div className="mb-4 flex items-center justify-between">
        <p className="text-muted-foreground">{screens.length} screens, by where they sit in the app</p>
        <label className="flex items-center gap-2">
          Thumbnails
          <Switch checked={thumbnails} onCheckedChange={(on) => setOptions({ thumbnails: on })} />
        </label>
      </div>
      <div className="gap-4 [columns:290px]">
        {roots.map((root) => (
          <RootCard key={root.screen.id} root={root} thumbnails={thumbnails} />
        ))}
      </div>
    </div>
  );
}

function RootCard({ root, thumbnails }: { root: TreeNode; thumbnails: boolean }) {
  const total = countTree(root);
  return (
    <div className="mb-4 break-inside-avoid rounded-xl border bg-card p-2">
      <TreeRows node={root} thumbnails={thumbnails} />
      {total > 1 && <p className="px-2 pt-1.5 pb-0.5 text-xs text-muted-foreground">{total} screens</p>}
    </div>
  );
}
