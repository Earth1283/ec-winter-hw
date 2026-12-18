// Geometry is stored in paper coordinates, independently of zoom or pixel density.
export const unit = 32;
export const tools = {
  Ink: ["Pen", "Highlighter", "Eraser", "Text", "Move", "Pan"],
  Draw: [
    "Point",
    "Segment",
    "Line",
    "Ray",
    "Vector",
    "Triangle",
    "Rectangle",
    "Polygon",
    "Circle",
    "Arc",
  ],
  Measure: ["Ruler", "Protractor", "Coordinates"],
  Construct: [
    "Midpoint",
    "Perpendicular bisector",
    "Parallel",
    "Perpendicular",
    "Angle bisector",
  ],
};
export const threePoints = [
  "Triangle",
  "Arc",
  "Protractor",
  "Parallel",
  "Perpendicular",
  "Angle bisector",
];
export function pointCount(tool) {
  if (tool === "Polygon") return Infinity;
  if (["Point", "Coordinates", "Text"].includes(tool)) return 1;
  return threePoints.includes(tool) ? 3 : 2;
}
export const help = {
  Pen: "Draw with your pen, finger or mouse.",
  Highlighter: "Drag to highlight.",
  Eraser: "Tap or drag across marks to erase whole strokes.",
  Move: "Drag a stroke or construction to move it.",
  Pan: "Drag to move the paper.",
  Text: "Tap the page to place a label.",
  Point: "Tap to place a point.",
  Coordinates: "Tap to mark coordinates relative to the origin.",
  Circle: "Set the center and a point on the circumference.",
  Arc: "Mark the center, start and end direction.",
  Polygon: "Tap each vertex, then tap the first point to close.",
  Triangle: "Set three vertices.",
  Rectangle: "Set two opposite corners.",
  Ruler: "Measure between two points. One grid square is one unit.",
  Protractor: "Set one arm, the vertex, then the second arm.",
  "Angle bisector": "Set one arm, the vertex, then the second arm.",
  Parallel:
    "Define a line with two points, then mark the point to draw through.",
  Perpendicular:
    "Define a line with two points, then mark the point to draw through.",
};
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
export const polar = (p, t, r) => ({
  x: p.x + Math.cos(t) * r,
  y: p.y + Math.sin(t) * r,
});
export const sweep = (start, end) =>
  Math.atan2(Math.sin(end - start), Math.cos(end - start));
export const rounded = (n) => Number(n.toFixed(2));
export function snapPoint(p, objects, zoom, grid) {
  let best = 10 / zoom,
    hit;
  for (const o of objects) {
    if (o.tool === "Pen" || o.tool === "Highlighter") continue;
    for (const q of o.points) {
      const d = distance(p, q);
      if (d < best) {
        hit = q;
        best = d;
      }
    }
    if (o.tool === "Midpoint" || o.tool === "Perpendicular bisector") {
      const m = midpoint(...o.points),
        d = distance(p, m);
      if (d < best) {
        hit = m;
        best = d;
      }
    }
  }
  return (
    hit ||
    (grid
      ? { x: Math.round(p.x / unit) * unit, y: Math.round(p.y / unit) * unit }
      : p)
  );
}
export function valid(tool, points) {
  if (points.length < Math.min(pointCount(tool), 3)) return false;
  if (points.length > 1 && distance(points[0], points[1]) < 0.01) return false;
  if (points.length === 3) {
    const [a, b, c] = points;
    if (["Parallel", "Perpendicular"].includes(tool)) return true;
    if (distance(a, c) < 0.01 || distance(b, c) < 0.01) return false;
    if (
      tool === "Triangle" &&
      Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) < 0.001
    )
      return false;
  }
  return true;
}
