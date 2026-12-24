interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
}

/** Draws a screenshot into a frame with round corners. It fills the frame from the top, as on the canvas. */
export function drawShot(context: CanvasRenderingContext2D, image: HTMLImageElement, { x, y, width, height, radius }: Frame) {
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const fullWidth = image.naturalWidth * scale;
  context.save();
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
  context.clip();
  context.drawImage(image, x + (width - fullWidth) / 2, y, fullWidth, image.naturalHeight * scale);
  context.restore();
}
