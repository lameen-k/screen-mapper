import ELK from "elkjs/lib/elk-api";
import ElkWorker from "elkjs/lib/elk-worker.min.js?worker";
import { type AutoLayout, elkGraph, type LayoutInput, packGroups } from "@/logic/layout";

const elk = new ELK({ workerFactory: () => new ElkWorker() });

/** Arranges the screens of every group with ELK, in a worker, then packs the groups together. */
export async function computeLayout({ groups, size }: LayoutInput): Promise<AutoLayout> {
  return packGroups(await Promise.all(groups.map((group) => elk.layout(elkGraph(group, size)))));
}
