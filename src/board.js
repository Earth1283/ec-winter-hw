import { draw, hitObject } from "./draw.js";
import {
  distance,
  midpoint,
  snapPoint,
  pointCount,
  valid,
} from "./geometry.js";

const clamp = (zoom) => Math.max(0.35, Math.min(5, zoom));
const average = (pair) => midpoint(...pair);
export function makeBoard(canvas, options, notify, askText) {
  let objects = [],
    undo = [],
    redo = [],
    anchors = [],
    draft = null,
    preview = null;
  let frame, drag, gesture, view, previousSize;
  const touches = new Map();
  // Reuse the last committed sheet during strokes rather than repainting
  // every pressure sample in the notebook on each pointer move.
  const background = document.createElement("canvas");
  let cachedObjects, cachedView, cachedPaper;
  function status() {
    notify({
      zoom: Math.round((view?.k || 1) * 100),
      canUndo: !!undo.length,
      canRedo: !!redo.length,
      count: objects.length,
      anchors: anchors.length,
    });
  }
  function render() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!view || !canvas.clientWidth || !canvas.clientHeight) return;
      const paper = options.current.paper;
      if (draft && !preview) {
        if (
          cachedObjects !== objects ||
          cachedView !== view ||
          cachedPaper !== paper
        ) {
          background.width = canvas.width;
          background.height = canvas.height;
          draw(canvas, objects, paper, view);
          background.getContext("2d").drawImage(canvas, 0, 0);
          cachedObjects = objects;
          cachedView = view;
          cachedPaper = paper;
        }
        draw(canvas, [], paper, view, draft, anchors, background);
      } else draw(canvas, preview || objects, paper, view, draft, anchors);
    });
  }
  function reset() {
    draft = null;
    drag = null;
    preview = null;
    anchors = [];
    render();
    status();
  }
  function commit(next) {
    if (next !== objects) {
      undo.push(objects);
      if (undo.length > 80) undo.shift();
      objects = next;
      redo = [];
    }
    reset();
  }
  const size = () => ({ x: canvas.clientWidth, y: canvas.clientHeight });
  const observer = new ResizeObserver(() => {
    const s = size();
    if (!s.x || !s.y) return;
    const ratio = Math.min(
      2,
      devicePixelRatio,
      Math.sqrt(8000000 / (s.x * s.y)),
    );
    canvas.width = Math.round(s.x * ratio);
    canvas.height = Math.round(s.y * ratio);
    if (!view) view = { x: s.x / 2, y: s.y / 2, k: 1 };
    else if (previousSize) {
      view.x += (s.x - previousSize.x) / 2;
      view.y += (s.y - previousSize.y) / 2;
    }
    cachedView = null;
    previousSize = s;
    render();
    status();
  });
  observer.observe(canvas);
  const local = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  const world = (p, v = view) => ({
    x: (p.x - v.x) / v.k,
    y: (p.y - v.y) / v.k,
  });
  function penPoint(e) {
    const p = world(local(e));
    if (e.pointerType === "pen" && e.pressure > 0)
      p.pressure = 0.4 + 1.35 * e.pressure;
    return p;
  }
  function zoom(k, at, from = world(at)) {
    const scale = clamp(k);
    view = { x: at.x - from.x * scale, y: at.y - from.y * scale, k: scale };
    render();
    status();
  }
  function toolPoint(pos) {
    return snapPoint(world(pos), objects, view.k, options.current.snap);
  }
  function stroke(tool, points) {
    return {
      tool,
      points,
      color: options.current.color,
      width: options.current.width,
    };
  }
  function erase(p) {
    const base = preview || objects;
    const i = hitObject(canvas, base, p, view);
    if (i >= 0) preview = base.filter((_, n) => n !== i);
  }
  function add(p, tool) {
    if (
      tool === "Polygon" &&
      anchors.length >= 3 &&
      distance(p, anchors[0]) < 12 / view.k
    ) {
      commit([...objects, stroke(tool, anchors)]);
      return;
    }
    if (
      anchors.length &&
      distance(anchors.at(-1), p) < 0.01 &&
      !(anchors.length === 2 && ["Parallel", "Perpendicular"].includes(tool))
    )
      return;
    const points = [...anchors, p];
    if (points.length === pointCount(tool)) {
      if (valid(tool, points)) commit([...objects, stroke(tool, points)]);
    } else anchors = points;
  }
  function pointerDown(e) {
    if (!view || e.button !== 0) return;
    const pos = local(e);
    if (e.pointerType === "touch") {
      if (drag?.pen) return;
      touches.set(e.pointerId, pos);
      canvas.setPointerCapture(e.pointerId);
      if (touches.size >= 2) {
        if (touches.size === 2) {
          draft = null;
          preview = null;
          drag = null;
          const pair = [...touches.values()];
          gesture = {
            anchor: world(average(pair)),
            dist: Math.max(1, distance(...pair)),
            k: view.k,
          };
          render();
        }
        return;
      }
    } else if (e.pointerType === "pen") {
      touches.clear();
      gesture = null;
      if (drag && !drag.pen) {
        preview = null;
        draft = null;
        drag = null;
      }
    }
    if (drag) return;
    canvas.setPointerCapture(e.pointerId);
    const { tool: chosen, pencil } = options.current;
    const tool = e.pointerType === "touch" && pencil ? "Pan" : chosen;
    const start = world(pos);
    drag = {
      id: e.pointerId,
      tool,
      pos,
      start,
      origin: { ...view },
      pen: e.pointerType === "pen",
    };
    if (tool === "Pan") return;
    if (tool === "Move") drag.index = hitObject(canvas, objects, start, view);
    else if (tool === "Eraser") erase(start);
    else if (tool === "Pen" || tool === "Highlighter")
      draft = stroke(tool, [penPoint(e)]);
    else drag.first = toolPoint(pos);
    render();
  }
  function pointerMove(e) {
    if (!view) return;
    const pos = local(e);
    if (touches.has(e.pointerId)) {
      touches.set(e.pointerId, pos);
      if (gesture && touches.size === 2) {
        const pair = [...touches.values()];
        zoom(
          (gesture.k * distance(...pair)) / gesture.dist,
          average(pair),
          gesture.anchor,
        );
        return;
      }
    }
    if (!drag || e.pointerId !== drag.id) return;
    const { tool, start, origin, index } = drag;
    const p = world(pos);
    if (tool === "Pan") {
      view = {
        x: origin.x + pos.x - drag.pos.x,
        y: origin.y + pos.y - drag.pos.y,
        k: origin.k,
      };
    } else if (tool === "Move") {
      if (index >= 0) {
        preview = objects.slice();
        const obj = objects[index];
        preview[index] = {
          ...obj,
          points: obj.points.map((pt) => ({
            ...pt,
            x: pt.x + p.x - start.x,
            y: pt.y + p.y - start.y,
          })),
        };
      }
    } else if (tool === "Eraser") erase(p);
    else if (tool === "Pen" || tool === "Highlighter") {
      const inputs = e.getCoalescedEvents?.();
      for (const sample of inputs?.length ? inputs : [e]) {
        const pt = penPoint(sample);
        if (distance(pt, draft.points.at(-1)) > 0.4 / view.k)
          draft.points.push(pt);
      }
    } else if (tool !== "Text") {
      const pts = anchors.length
        ? [...anchors, toolPoint(pos)]
        : [drag.first, toolPoint(pos)];
      if (pts.length === pointCount(tool) && valid(tool, pts))
        draft = stroke(tool, pts);
      else if (pts.length > 1) draft = stroke("Segment", pts.slice(-2));
    }
    render();
  }
  function pointerUp(e) {
    touches.delete(e.pointerId);
    if (touches.size < 2) gesture = null;
    if (!drag || drag.id !== e.pointerId) return;
    const { tool, first, pos } = drag;
    if (e.type === "pointercancel") {
      draft = null;
      preview = null;
      drag = null;
      render();
      return;
    }
    const end = local(e);
    if (tool === "Pen" || tool === "Highlighter") {
      const p = world(end);
      if (distance(draft.points.at(-1), p) > 1 / view.k) draft.points.push(p);
      commit([...objects, draft]);
    } else if (tool === "Text") {
      askText((value) => {
        if (value)
          commit([...objects, { ...stroke("Text", [first]), text: value }]);
      });
    } else if (tool === "Move" || tool === "Eraser") {
      if (preview) commit(preview);
    } else if (tool !== "Pan") {
      if (!anchors.length && distance(pos, end) > 6 && pointCount(tool) > 1)
        add(first, tool);
      add(toolPoint(end), tool);
    }
    drag = null;
    preview = null;
    draft = null;
    render();
    status();
  }
  function wheel(e) {
    e.preventDefault();
    if (view && !drag) zoom(view.k * Math.exp(-e.deltaY * 0.002), local(e));
  }
  const events = {
    pointerdown: pointerDown,
    pointermove: pointerMove,
    pointerup: pointerUp,
    pointercancel: pointerUp,
    wheel,
  };
  for (const [name, fn] of Object.entries(events))
    canvas.addEventListener(name, fn, { passive: false });
  return {
    destroy() {
      observer.disconnect();
      background.width = 0;
      canvas.width = 0;
      cancelAnimationFrame(frame);
      for (const [name, fn] of Object.entries(events))
        canvas.removeEventListener(name, fn);
    },
    reset,
    render,
    undo() {
      if (anchors.length) {
        anchors.pop();
        render();
        status();
        return;
      }
      if (undo.length) {
        redo.push(objects);
        objects = undo.pop();
        reset();
      }
    },
    redo() {
      if (redo.length) {
        undo.push(objects);
        objects = redo.pop();
        reset();
      }
    },
    clear() {
      if (objects.length) commit([]);
      else reset();
    },
    finish() {
      if (anchors.length >= 3 && options.current.tool === "Polygon")
        commit([...objects, stroke("Polygon", anchors)]);
    },
    zoom(factor) {
      if (view) zoom(view.k * factor, midpoint({ x: 0, y: 0 }, size()));
    },
    home() {
      view = { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2, k: 1 };
      reset();
    },
    save() {
      draw(canvas, objects, options.current.paper, view);
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.download = "English-C-working.png";
        link.href = url;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      });
      render();
    },
  };
}
