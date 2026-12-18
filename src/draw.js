import {
  unit,
  angle,
  midpoint,
  distance,
  sweep,
  polar,
  rounded,
} from "./geometry.js";

function paper(ctx, style, { x, y, k }, width, height) {
  ctx.fillStyle = "#fffefa";
  ctx.fillRect(0, 0, width, height);
  const step = unit * k,
    startX = x % step,
    startY = y % step;
  ctx.lineWidth = 1;
  ctx.strokeStyle = "#dfe6ef";
  ctx.fillStyle = "#bbcadb";
  if (style === "Blank") return;
  if (style === "Dots") {
    for (let i = startX; i < width; i += step)
      for (let j = startY; j < height; j += step)
        ctx.fillRect(i - 1, j - 1, 2, 2);
    return;
  }
  ctx.beginPath();
  for (let j = startY; j < height; j += step) {
    ctx.moveTo(0, j);
    ctx.lineTo(width, j);
  }
  if (style !== "Ruled")
    for (let i = startX; i < width; i += step) {
      ctx.moveTo(i, 0);
      ctx.lineTo(i, height);
    }
  ctx.stroke();
  if (style !== "Axes") return;
  ctx.strokeStyle = "#7d90a8";
  ctx.fillStyle = "#4e6581";
  ctx.beginPath();
  ctx.moveTo(x, 0);
  ctx.lineTo(x, height);
  ctx.moveTo(0, y);
  ctx.lineTo(width, y);
  ctx.stroke();
  ctx.font = "11px system-ui";
  ctx.textAlign = "center";
  const tick = step < 23 ? 5 : 1;
  for (let i = x % (step * tick); i < width; i += step * tick)
    ctx.fillText(Math.round((i - x) / step), i, y + 14);
  for (let j = y % (step * tick); j < height; j += step * tick)
    if (Math.abs(j - y) > 1)
      ctx.fillText(Math.round((y - j) / step), x - 13, j + 4);
}

function ink(ctx, o) {
  const pts = o.points;
  const width = (p) =>
    o.width * (o.tool === "Highlighter" ? 6 : (p.pressure ?? 1));
  let prev = pts[0];
  if (o.tool === "Highlighter") ctx.globalAlpha = 0.32;
  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(prev.x, prev.y, width(prev) / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const variable =
    pts.some((p) => p.pressure !== undefined) && o.tool === "Pen";
  ctx.beginPath();
  ctx.moveTo(prev.x, prev.y);
  ctx.lineWidth = width(prev);
  for (let i = 1; i < pts.length; i++) {
    const end = i === pts.length - 1 ? pts[i] : midpoint(pts[i], pts[i - 1]);
    if (variable) {
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineWidth = width(pts[i - 1]);
    }
    ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, end.x, end.y);
    if (variable) ctx.stroke();
    prev = end;
  }
  if (!variable) ctx.stroke();
}

// Drawing and hit-testing share the same geometry so lines can be selected
// even far from their construction points.
function shape(ctx, o, extent, hit, tolerance) {
  const { tool, points } = o;
  const [a, b, c] = points;
  const path = new Path2D(),
    labels = [],
    dots = [];
  const line = (p, q) => {
    path.moveTo(p.x, p.y);
    path.lineTo(q.x, q.y);
  };
  const axis = (p, t, both = true) =>
    line(both ? polar(p, t, -extent) : p, polar(p, t, extent));
  const arrow = (p, q) => {
    const t = angle(p, q);
    for (const d of [-0.45, 0.45])
      line(q, polar(q, t + d, -Math.min(13, distance(p, q) * 0.35)));
  };
  const arc = (p, r, t, w) => {
    path.moveTo(p.x + r * Math.cos(t), p.y + r * Math.sin(t));
    path.arc(p.x, p.y, r, t, t + w, w < 0);
  };
  const label = (p, text) => labels.push({ p, text });
  if (tool === "Text") label(a, o.text);
  else if (tool === "Point" || tool === "Coordinates") {
    dots.push(a);
    if (tool === "Coordinates")
      label(
        { x: a.x + 8, y: a.y - 8 },
        "(" + rounded(a.x / unit) + ", " + rounded(-a.y / unit) + ")",
      );
  } else if (tool === "Circle" || tool === "Arc") {
    const t = angle(a, b);
    arc(a, distance(a, b), t, c ? sweep(t, angle(a, c)) : 2 * Math.PI);
    dots.push(a);
  } else if (tool === "Rectangle") path.rect(a.x, a.y, b.x - a.x, b.y - a.y);
  else if (
    tool === "Triangle" ||
    tool === "Polygon" ||
    tool === "Pen" ||
    tool === "Highlighter"
  ) {
    path.moveTo(a.x, a.y);
    for (let j = 1; j < points.length; j++)
      path.lineTo(points[j].x, points[j].y);
    if (tool === "Triangle" || tool === "Polygon") path.closePath();
  } else if (tool === "Protractor" || tool === "Angle bisector") {
    const t = angle(b, a),
      turn = sweep(t, angle(b, c)),
      half = t + turn / 2;
    const r = Math.min(32, distance(a, b) * 0.42, distance(b, c) * 0.42);
    line(b, a);
    line(b, c);
    arc(b, r, t, turn);
    if (tool === "Angle bisector") axis(b, half, false);
    else
      label(
        polar(b, half, r + 16),
        rounded((Math.abs(turn) * 180) / Math.PI) + "°",
      );
  } else if (tool === "Parallel" || tool === "Perpendicular") {
    line(a, b);
    dots.push(c);
    axis(c, angle(a, b) + (tool === "Parallel" ? 0 : Math.PI / 2));
  } else if (tool === "Line" || tool === "Ray") {
    axis(a, angle(a, b), tool === "Line");
    if (tool === "Ray") dots.push(a);
  } else {
    line(a, b);
    if (tool === "Vector") arrow(a, b);
    if (tool === "Ruler") {
      dots.push(a, b);
      const p = midpoint(a, b);
      label({ x: p.x, y: p.y - 10 }, rounded(distance(a, b) / unit) + " u");
    }
    if (tool === "Midpoint" || tool === "Perpendicular bisector") {
      const m = midpoint(a, b);
      dots.push(m);
      if (tool === "Perpendicular bisector") axis(m, angle(a, b) + Math.PI / 2);
    }
  }
  ctx.font = tool === "Text" ? "19px system-ui" : "600 14px system-ui";
  if (hit) {
    ctx.lineWidth = o.width * (tool === "Highlighter" ? 6 : 1) + 2 * tolerance;
    if (
      ctx.isPointInStroke(path, hit.x, hit.y) ||
      dots.some((p) => distance(hit, p) <= tolerance + 4)
    )
      return true;
    if (points.length === 1 && distance(a, hit) < tolerance + 4) return true;
    return labels.some(
      ({ p, text }) =>
        hit.x > p.x - tolerance &&
        hit.x < p.x + ctx.measureText(text).width + tolerance &&
        Math.abs(hit.y - p.y) < 20 + tolerance,
    );
  }
  ctx.stroke(path);
  for (const p of dots) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(3, o.width), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const { p, text } of labels) {
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#fffefa";
    ctx.strokeText(text, p.x, p.y);
    ctx.fillText(text, p.x, p.y);
  }
}
function reach(view, width, height) {
  return ((Math.abs(view.x) + Math.abs(view.y) + width + height) * 2) / view.k;
}
export function hitObject(canvas, objects, p, view) {
  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.resetTransform();
  ctx.lineCap = "round";
  const hit = objects.findLastIndex((o) =>
    shape(
      ctx,
      o,
      reach(view, canvas.clientWidth, canvas.clientHeight) +
        distance(o.points[0], p),
      p,
      7 / view.k,
    ),
  );
  ctx.restore();
  return hit;
}
export function draw(
  canvas,
  objects,
  style,
  view,
  draft,
  anchors = [],
  background,
) {
  const ctx = canvas.getContext("2d");
  const width = canvas.clientWidth,
    height = canvas.clientHeight;
  if (!width || !height || !view) return;
  const { x, y, k } = view;
  ctx.save();
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  if (background) ctx.drawImage(background, 0, 0, width, height);
  else paper(ctx, style, view, width, height);
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const extent = reach(view, width, height);
  for (const o of draft ? [...objects, draft] : objects) {
    ctx.save();
    ctx.lineWidth = o.width;
    ctx.fillStyle = o.color;
    ctx.strokeStyle = o.color;
    if (o.tool === "Pen" || o.tool === "Highlighter") ink(ctx, o);
    else shape(ctx, o, extent + Math.hypot(o.points[0].x, o.points[0].y));
    ctx.restore();
  }
  if (anchors.length) {
    ctx.strokeStyle = "#255ac5";
    ctx.lineWidth = 1 / k;
    ctx.setLineDash([5 / k, 4 / k]);
    ctx.beginPath();
    for (const p of anchors) ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const p of anchors) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4 / k, 0, 2 * Math.PI);
      ctx.fillStyle = "#255ac5";
      ctx.fill();
      ctx.strokeStyle = "white";
      ctx.stroke();
    }
  }
  ctx.restore();
}
