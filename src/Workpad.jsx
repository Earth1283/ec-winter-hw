import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  PenNib,
  Highlighter,
  Eraser,
  TextT,
  Cursor,
  HandPalm,
  CompassTool,
  Plus,
  Minus,
  ArrowClockwise,
  ArrowCounterClockwise,
  DownloadSimple,
  ArrowsOut,
  Trash,
  X,
  SlidersHorizontal,
  NotePencil,
  CaretDown,
  Check,
} from "@phosphor-icons/react";
import { tools, help } from "./geometry.js";
import { makeBoard } from "./board.js";
import "./workpad.css";

const icons = [PenNib, Highlighter, Eraser, TextT, Cursor, HandPalm];
const inks = {
  Ink: "#192f50",
  Blue: "#2056cc",
  Red: "#bb3932",
  Green: "#147251",
  Gold: "#e99812",
};
function Tool({ name, icon: Icon, ...props }) {
  return (
    <button type="button" title={name} aria-label={name} {...props}>
      <Icon size={20} />
    </button>
  );
}
export default function Workpad({ open, close, problem }) {
  const dialog = useRef(null),
    canvas = useRef(null),
    board = useRef(null),
    toolbar = useRef(null);
  const [settings, configure] = useState({
    paper: "Grid",
    tool: "Pen",
    width: 2,
    color: inks.Ink,
    snap: false,
    pencil: false,
  });
  const options = useRef(settings);
  const [menu, show] = useState("");
  const [info, update] = useState({ zoom: 100 });
  const [textEntry, ask] = useState(null);
  const { tool, paper, color, width, snap, pencil } = settings;
  const drawing = tools.Ink.includes(tool);
  const set = (patch) => configure((old) => ({ ...old, ...patch }));
  function select(t) {
    ask(null);
    board.current.reset();
    set({ tool: t });
    show("");
  }
  function toggle(m) {
    show(menu === m ? "" : m);
  }
  useLayoutEffect(() => {
    const pad = makeBoard(canvas.current, options, update, (submit) =>
      ask(() => submit),
    );
    board.current = pad;
    return () => pad.destroy();
  }, []);
  useLayoutEffect(() => {
    options.current = settings;
    board.current.render();
  }, [settings]);
  useEffect(() => {
    const el = dialog.current;
    if (!open) return;
    el.showModal();
    const dismiss = (e) => {
      if (!toolbar.current.contains(e.target)) show("");
    };
    el.addEventListener("pointerdown", dismiss);
    return () => {
      el.removeEventListener("pointerdown", dismiss);
      el.close();
    };
  }, [open]);
  function cancel(e) {
    e.preventDefault();
    if (textEntry) ask(null);
    else if (menu) show("");
    else if (info.anchors) board.current.reset();
    else close();
  }
  function shortcut(e) {
    if (textEntry || e.target.tagName === "INPUT") return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      e.shiftKey ? board.current.redo() : board.current.undo();
    }
    if (e.key === "Enter" && info.anchors >= 3 && tool === "Polygon") {
      e.preventDefault();
      board.current.finish();
    }
  }
  return createPortal(
    <dialog
      className="workpad"
      ref={dialog}
      aria-label="Show your work"
      onCancel={cancel}
      onKeyDown={shortcut}
    >
      <div className="workGrid">
        <div className="workHead">
          <h2>
            <NotePencil />
            Show your work
          </h2>
          <Tool
            name="Undo"
            disabled={!info.canUndo && !info.anchors}
            icon={ArrowCounterClockwise}
            onClick={() => board.current.undo()}
          />
          <Tool
            name="Redo"
            disabled={!info.canRedo}
            icon={ArrowClockwise}
            onClick={() => board.current.redo()}
          />
          <Tool
            name="Clear paper"
            disabled={!info.count}
            icon={Trash}
            onClick={() => board.current.clear()}
          />
          <Tool
            name="Save visible paper as PNG"
            icon={DownloadSimple}
            onClick={() => board.current.save()}
          />
          <Tool name="Close workspace" icon={X} onClick={close} />
        </div>
        <details
          className="workQuestion"
          open={window.matchMedia("(min-width: 930px)").matches}
        >
          <summary>Question</summary>
          <div>{problem}</div>
        </details>
        <div className="workTools" ref={toolbar}>
          {tools.Ink.map((t, i) => (
            <Tool
              name={t}
              key={t}
              aria-pressed={tool === t}
              icon={icons[i]}
              onClick={() => select(t)}
            />
          ))}
          <button
            className="construction"
            aria-label="Geometry tools"
            title="Geometry tools"
            aria-expanded={menu === "geo"}
            aria-pressed={!drawing}
            onClick={() => toggle("geo")}
          >
            <CompassTool size={21} />
            <span>{drawing ? "Geometry" : tool}</span>
            <CaretDown />
          </button>
          <span className="workDivider" />
          <button
            aria-label="Ink and paper"
            title="Ink and paper"
            aria-expanded={menu === "style"}
            onClick={() => toggle("style")}
          >
            <span className="inkDot" style={{ background: color }} />
            <SlidersHorizontal size={19} />
          </button>
          {menu === "geo" && (
            <div className="toolMenu">
              {Object.entries(tools)
                .slice(1)
                .map(([category, list]) => (
                  <div key={category}>
                    <b>{category}</b>
                    <div className="toolList">
                      {list.map((t) => (
                        <button
                          key={t}
                          aria-pressed={t === tool}
                          onClick={() => select(t)}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          )}
          {menu === "style" && (
            <div className="toolMenu">
              <b>Ink</b>
              <div className="toolList">
                {Object.entries(inks).map(([label, hex]) => (
                  <button
                    key={hex}
                    title={label}
                    aria-label={label}
                    aria-pressed={color === hex}
                    onClick={() => set({ color: hex })}
                  >
                    <span className="inkDot" style={{ background: hex }} />
                  </button>
                ))}
              </div>
              <b>Stroke</b>
              <div className="toolList">
                {[1, 2, 4, 6].map((n) => (
                  <button
                    key={n}
                    aria-label={n + " px"}
                    aria-pressed={width === n}
                    onClick={() => set({ width: n })}
                  >
                    <span
                      style={{
                        display: "block",
                        width: 32,
                        background: color,
                        height: n,
                        borderRadius: 4,
                      }}
                    />
                  </button>
                ))}
              </div>
              <b>Paper</b>
              <div className="toolList">
                {["Blank", "Ruled", "Grid", "Dots", "Axes"].map((t) => (
                  <button
                    key={t}
                    aria-pressed={paper === t}
                    onClick={() => set({ paper: t })}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <label>
                <input
                  type="checkbox"
                  checked={snap}
                  onChange={() => set({ snap: !snap })}
                />
                Snap constructions to grid
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={pencil}
                  onChange={() => set({ pencil: !pencil })}
                />
                Pencil only for touchscreens
              </label>
              <small>
                With Pencil only, drag a finger to pan. Pinch to zoom in either
                mode.
              </small>
              <button className="link" onClick={() => show("")}>
                <Check />
                Done
              </button>
            </div>
          )}
        </div>
        <div className="paperArea">
          <canvas
            ref={canvas}
            aria-label="Drawing paper"
            style={{
              cursor:
                tool === "Pan"
                  ? "grab"
                  : tool === "Move"
                    ? "move"
                    : "crosshair",
            }}
          />
          {textEntry && (
            <form
              className="textEntry"
              onSubmit={(e) => {
                e.preventDefault();
                textEntry(new FormData(e.target).get("label").trim());
                ask(null);
              }}
            >
              <input
                name="label"
                placeholder="Enter a label"
                aria-label="Label text"
                maxLength={100}
                autoFocus
                required
              />
              <Tool
                name="Add label"
                icon={Check}
                onClick={(e) => e.currentTarget.form.requestSubmit()}
              />
              <Tool name="Cancel label" icon={X} onClick={() => ask(null)} />
            </form>
          )}
        </div>
        <div className="workFoot">
          <div className="toolHint" aria-live="polite">
            <b>{tool}</b> {help[tool] || "Drag or tap two points."}
          </div>
          {info.anchors > 0 && (
            <div className="workActions">
              {tool === "Polygon" && info.anchors >= 3 && (
                <button className="link" onClick={() => board.current.finish()}>
                  Finish
                </button>
              )}
              <button className="link" onClick={() => board.current.reset()}>
                Cancel
              </button>
            </div>
          )}
          <Tool
            name="Zoom out"
            icon={Minus}
            onClick={() => board.current.zoom(0.8)}
          />
          <span>{info.zoom}%</span>
          <Tool
            name="Zoom in"
            icon={Plus}
            onClick={() => board.current.zoom(1.25)}
          />
          <Tool
            name="Reset view"
            icon={ArrowsOut}
            onClick={() => board.current.home()}
          />
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
