import React, { useState, useRef, useMemo, useEffect } from "react";
import {
  CaretDown,
  Check,
  Target,
  X,
  MagnifyingGlass,
  ArrowRight,
} from "@phosphor-icons/react";
import { matchesFor, optionsFor } from "./matching.js";
const filters = ["Class", "Level", "Student name"];
const kinds = ["Total", "Daily", "Weekly", "Open practice"];
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const countLabel = (n) => n + " student" + (n === 1 ? "" : "s");
function chipsLabel(item) {
  return item.type === "Student name"
    ? item.label + " (@" + item.members[0].username + ")"
    : item.label;
}
function Assignees({ items, selected, change }) {
  const [filter, setFilter] = useState("Class");
  const [open, expand] = useState(false);
  const [query, search] = useState("");
  const [index, focus] = useState(0);
  const input = useRef(null);
  const list = useRef(null);
  const matches = useMemo(
    () =>
      matchesFor(
        items.filter((x) => x.type === filter),
        query,
      ),
    [filter, items, query],
  );
  function select(item) {
    if (!item) return;
    change(
      selected.includes(item)
        ? selected.filter((x) => x !== item)
        : [...selected, item],
    );
    if (query) {
      search("");
      focus(0);
    }
    input.current.focus();
    expand(false);
  }
  function key(e) {
    if (e.nativeEvent.isComposing || e.ctrlKey || e.metaKey) return;
    if (e.altKey && ["1", "2", "3"].includes(e.key)) {
      e.preventDefault();
      setFilter(filters[Number(e.key) - 1]);
      focus(0);
      search("");
      expand(true);
      return;
    }
    if (e.key === "Escape") {
      expand(false);
      return;
    }
    if (e.key === "Backspace" && !query && selected.length) {
      change(selected.slice(0, -1));
      return;
    }
    if (!["Enter", "ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    if (!open) {
      expand(true);
      return;
    }
    if (e.key === "Enter") select(matches[index]);
    else
      focus(
        (index + (e.key === "ArrowUp" ? -1 : 1) + matches.length) %
          (matches.length || 1),
      );
  }
  useEffect(() => {
    if (open)
      list.current?.children[index]?.scrollIntoView({ block: "nearest" });
  }, [open, index, filter]);
  return (
    <div
      className="assign"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) expand(false);
      }}
    >
      <div className="between">
        <label htmlFor="people">Assign to</label>
        {!!selected.length && (
          <button className="link" onClick={() => change([])}>
            Clear all
          </button>
        )}
      </div>
      <div className="filters">
        {filters.map((t) => (
          <button
            key={t}
            title={"Alt + " + (filters.indexOf(t) + 1)}
            aria-keyshortcuts={"Alt+" + (filters.indexOf(t) + 1)}
            aria-pressed={filter === t}
            onClick={() => {
              setFilter(t);
              focus(0);
              search("");
              expand(true);
              input.current.focus();
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {selected.length > 0 && (
        <div className="tags">
          {selected.map((x) => (
            <button
              key={x.id}
              aria-label={"Remove " + chipsLabel(x)}
              onClick={() => select(x)}
            >
              {chipsLabel(x)}
              <X />
            </button>
          ))}
        </div>
      )}
      <div className="combo">
        <MagnifyingGlass size={20} />
        <input
          id="people"
          role="combobox"
          autoComplete="off"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-controls="recipients"
          aria-activedescendant={
            open && matches[index] ? "option-" + index : undefined
          }
          placeholder={
            filter === "Class"
              ? "Search sections or homerooms"
              : filter === "Level"
                ? "Search levels"
                : "Search names or usernames"
          }
          value={query}
          ref={input}
          onKeyDown={key}
          onFocus={() => expand(true)}
          onClick={() => expand(true)}
          onChange={(e) => {
            search(e.target.value);
            focus(0);
            expand(true);
          }}
        />
        <button
          aria-label="Toggle results"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            input.current.focus();
            expand(!open);
          }}
        >
          <CaretDown />
        </button>
        {open && (
          <div
            className="results"
            id="recipients"
            role="listbox"
            aria-label={filter}
            aria-multiselectable="true"
            ref={list}
          >
            {matches.map((x, i) => (
              <div
                role="option"
                aria-selected={selected.includes(x)}
                className={index === i ? "highlight" : ""}
                id={"option-" + i}
                key={x.id}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => select(x)}
              >
                <span className="tick">
                  {selected.includes(x) && <Check weight="bold" />}
                </span>
                <span>{x.label}</span>
                <small>
                  {filter === "Student name"
                    ? "@" + x.members[0].username
                    : countLabel(x.members.length)}
                </small>
              </div>
            ))}
            {!matches.length && (
              <p>No matches in {filter.toLowerCase()}. Try another search.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
export default function Goals({ roster, save }) {
  const options = useMemo(() => optionsFor(roster), [roster]);
  const [selected, change] = useState([]);
  const [kind, set] = useState("Total");
  const [due, date] = useState(iso(Date.now() + 28 * 86400000));
  const [target, amount] = useState("20");
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const open = kind === "Open practice";
  const members = [...new Set(selected.flatMap((x) => x.members))];
  const existing = members.filter((x) => x.goal);
  const disabled =
    busy ||
    !members.length ||
    (!open &&
      (!Number.isInteger(+target) ||
        +target < 1 ||
        +target > 1845 ||
        due < iso(Date.now())));
  async function assign() {
    if (disabled) return;
    if (
      existing.length &&
      !confirm(
        "Replace current goals for " +
          countLabel(existing.length) +
          "? Their practice history will be kept and goal progress will restart.",
      )
    )
      return;
    wait(true);
    fail("");
    try {
      await save({
        kind,
        target: open ? null : +target,
        due: open ? null : due,
        recipients: members.map((x) => ({
          username: x.username,
          version: x.goal?.version || 0,
        })),
        replace: !!existing.length,
      });
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section
      className="panel goalEditor"
      onKeyDown={(e) => {
        if (
          !e.nativeEvent.isComposing &&
          (e.ctrlKey || e.metaKey) &&
          e.key === "Enter"
        ) {
          e.preventDefault();
          if (!e.repeat) assign();
        }
      }}
    >
      <h2>
        <Target />
        Homework goal
      </h2>
      <div className="goalLayout">
        <div>
          <div className="chips">
            {kinds.map((k) => (
              <button key={k} aria-pressed={k === kind} onClick={() => set(k)}>
                {k}
              </button>
            ))}
          </div>
          {!open && (
            <div className="fields">
              <label>
                Problems
                {kind === "Daily"
                  ? " per day"
                  : kind === "Weekly"
                    ? " per week"
                    : ""}
                <input
                  type="number"
                  min="1"
                  max="1845"
                  value={target}
                  onChange={(e) => amount(e.target.value)}
                />
              </label>
              <label>
                Due date
                <input
                  type="date"
                  value={due}
                  min={iso(Date.now())}
                  onChange={(e) => date(e.target.value)}
                />
              </label>
            </div>
          )}
          <p>
            {open
              ? "Practice without a target or deadline."
              : "Unique answers count from assignment through the due date (UTC)."}{" "}
            {kind === "Daily"
              ? "Resets at midnight."
              : kind === "Weekly"
                ? "Resets on Monday."
                : ""}
          </p>
        </div>
        <div>
          <Assignees items={options} selected={selected} change={change} />
          <p className="help">
            ↑ ↓ to move, Enter to select, Esc to close. Ctrl or ⌘ + Enter to
            assign.
          </p>
        </div>
      </div>
      {members.length > 0 && (
        <details>
          <summary>
            {countLabel(members.length)} selected
            {existing.length
              ? ", " +
                existing.length +
                (existing.length === 1 ? " existing goal" : " existing goals") +
                " will be replaced"
              : ""}
          </summary>
          {members.map((r) => (
            <div className="between preview" key={r.username}>
              <span>
                {r.name} (@{r.username})
              </span>
              <span>{r.goal?.kind || "No goal"}</span>
            </div>
          ))}
        </details>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={disabled} onClick={assign}>
        {members.length
          ? "Assign to " + countLabel(members.length)
          : "Assign goal"}{" "}
        <ArrowRight />
      </button>
    </section>
  );
}
