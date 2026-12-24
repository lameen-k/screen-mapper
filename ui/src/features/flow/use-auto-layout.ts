import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { AutoLayout, LayoutInput } from "@/logic/layout";
import { computeLayout } from "./auto-layout";

/**
 * Runs the layout only when the structure of the map changes. Until a new layout
 * is ready the previous one is returned, so the canvas never goes blank.
 */
export function useAutoLayout(input: LayoutInput): AutoLayout | undefined {
  const [layout, setLayout] = useState<AutoLayout>();
  const structure = JSON.stringify(input);
  useEffect(() => {
    let outdated = false;
    computeLayout(JSON.parse(structure) as LayoutInput)
      .then((next) => {
        if (!outdated) setLayout(next);
      })
      .catch((error: Error) => toast.error(`Could not arrange the screens: ${error.message}`));
    return () => {
      outdated = true;
    };
  }, [structure]);
  return layout;
}
