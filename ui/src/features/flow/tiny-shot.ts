import { useCallback, useState } from "react";
import { drawShot } from "@/lib/draw-shot";

/** Wide enough for the overview, also on a display with two pixels per point. */
const WIDTH = 160;

/** Address of the tiny copy of an image, by its content hash and shape. They are a few kilobytes each. */
const copies = new Map<string, string>();

export interface Shape {
  width: number;
  height: number;
  radius: number;
}

/**
 * A tiny copy of a screenshot for the overview. Scaling a hundred larger images down for
 * every frame of a zoom, and cutting their corners off, is what kept WebKit busy.
 */
export function useTinyShot(hash: string, { width, height, radius }: Shape) {
  const key = `${hash} ${width}x${height} ${radius}`;
  const [url, setUrl] = useState(() => copies.get(key));
  const onLoad = useCallback(
    ({ currentTarget: image }: { currentTarget: HTMLImageElement }) => {
      if (copies.has(key)) return;
      const canvas = document.createElement("canvas");
      canvas.width = WIDTH;
      canvas.height = Math.round((WIDTH * height) / width);
      const context = canvas.getContext("2d");
      if (!context) return;
      context.imageSmoothingQuality = "high";
      context.scale(WIDTH / width, WIDTH / width);
      drawShot(context, image, { x: 0, y: 0, width, height, radius });
      canvas.toBlob((blob) => {
        if (!blob) return;
        if (!copies.has(key)) copies.set(key, URL.createObjectURL(blob));
        setUrl(copies.get(key));
      });
    },
    [key, width, height, radius],
  );
  return { url, onLoad };
}
