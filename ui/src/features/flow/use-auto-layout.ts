import ELK from "elkjs/lib/elk-api";
import ElkWorker from "elkjs/lib/elk-worker.min.js?worker";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { type AutoLayout, elkGraph, type LayoutInput, packGroups } from "@/logic/layout";

const elk = new ELK({ workerFactory: () => new ElkWorker() });

async function computeLayout({ groups, size }: LayoutInput): Promise<AutoLayout> {
  return packGroups(await Promise.all(groups.map((group) => elk.layout(elkGraph(group, size)))));
}

/**
 * Runs ELK in a worker, only when the structure of the map changes. Until a new layout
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
