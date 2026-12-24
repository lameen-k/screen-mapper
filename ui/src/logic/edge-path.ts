import { COLUMN_GAP, type Point, type Rect, type Route } from "./layout";

export interface EdgePath {
  d: string;
  label: Point;
  /** Where the arrowhead goes, and the direction it points in, in degrees. */
  head: Point & { angle: number };
}

const RADIUS = 18;

/** Follows the route from the automatic layout, with rounded corners. */
export function routedPath(points: Point[]): EdgePath {
  const parts = [`M${points[0].x},${points[0].y}`];
  for (let i = 1; i < points.length - 1; i += 1) {
    const corner = points[i];
    const before = towards(corner, points[i - 1]);
    const after = towards(corner, points[i + 1]);
    parts.push(`L${before.x},${before.y}Q${corner.x},${corner.y} ${after.x},${after.y}`);
  }
  const end = points[points.length - 1];
  parts.push(`L${end.x},${end.y}`);
  return { d: parts.join(""), label: labelAt(end), head: headAt(end, points[points.length - 2]) };
}

function headAt(end: Point, before: Point): EdgePath["head"] {
  return { ...end, angle: (Math.atan2(end.y - before.y, end.x - before.x) * 180) / Math.PI };
}

function towards(corner: Point, other: Point): Point {
  const length = Math.hypot(other.x - corner.x, other.y - corner.y) || 1;
  const distance = Math.min(RADIUS, length / 2);
  return {
    x: corner.x + ((other.x - corner.x) / length) * distance,
    y: corner.y + ((other.y - corner.y) / length) * distance,
  };
}

/**
 * Just before the arrow arrives. Connections that leave the same screen arrive at different
 * ones, so there the labels do not cover each other.
 */
function labelAt(end: Point): Point {
  return { x: end.x - COLUMN_GAP / 2, y: end.y };
}

/** Curve between two boxes, leaving and arriving on the sides that face each other. */
export function curvedPath(from: Rect, to: Rect): EdgePath {
  const a = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  const b = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
  const gapX = Math.abs(b.x - a.x) - (from.width + to.width) / 2;
  const gapY = Math.abs(b.y - a.y) - (from.height + to.height) / 2;
  const sideways = gapX >= gapY || gapX > 60;
  const direction = Math.sign(sideways ? b.x - a.x : b.y - a.y) || 1;

  const start = { ...a };
  const end = { ...b };
  if (sideways) {
    start.x += (direction * from.width) / 2;
    end.x -= (direction * to.width) / 2;
  } else {
    start.y += (direction * from.height) / 2;
    end.y -= (direction * to.height) / 2;
  }
  const reach = Math.max(50, Math.abs(sideways ? end.x - start.x : end.y - start.y) * 0.45) * direction;
  const c1 = sideways ? { x: start.x + reach, y: start.y } : { x: start.x, y: start.y + reach };
  const c2 = sideways ? { x: end.x - reach, y: end.y } : { x: end.x, y: end.y - reach };
  return {
    d: `M${start.x},${start.y}C${c1.x},${c1.y} ${c2.x},${c2.y} ${end.x},${end.y}`,
    label: { x: (start.x + 3 * c1.x + 3 * c2.x + end.x) / 8, y: (start.y + 3 * c1.y + 3 * c2.y + end.y) / 8 },
    head: headAt(end, c2),
  };
}

/** A route only holds while both screens are where the layout put them. */
export function routeStillFits(route: Route | undefined, from: Point, to: Point): route is Route {
  const same = (a: Point, b: Point) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1;
  return route !== undefined && same(route.from, from) && same(route.to, to);
}
