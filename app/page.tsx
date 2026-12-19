"use client";
import { useEffect, useState, useRef } from "react";
import {
  PanelsTopLeft,
  History,
  CloudCheck,
  FileText,
  Sparkles,
  Plus,
  CalendarDays,
  CircleDashed,
  CircleCheck,
  CircleDotDashed,
  Ellipsis,
  SlidersHorizontal,
  X,
  Trash2,
  UserRound,
  ClipboardList,
  ArrowLeft,
} from "lucide-react";
import { parse, states, day } from "../lib/actions.mjs";
type Task = {
  title: string;
  owner: string;
  deadline: string;
  status: string;
  id: string;
  demo?: boolean;
};
type Meeting = { notes: string; time: string; ids: string[] };
const sample =
  "Priya will send the revised proposal by Friday.\nAlex is working on the onboarding flow by Monday.\nSam completed the accessibility review.";
const examples = [
  ["Finalize landing page copy", "Sarah Chen", 2],
  ["Share Q3 budget proposal", "James Wilson", 4],
  ["Prepare product demo", "Maya Patel", 6],
  ["Update onboarding flow", "Alex Morgan", 3],
  ["Review API documentation", "Maya Patel", 5],
  ["Send meeting recap", "James Wilson", 0],
  ["Confirm launch timeline", "Sarah Chen", -1],
];
function blank(status = states[0]): Task {
  return {
    title: "",
    owner: "",
    deadline: "",
    status,
    id: crypto.randomUUID(),
  };
}
function fmt(d: string) {
  return d
    ? new Date(d + "T12:00:00").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        ...(d.slice(0, 4) !== day().slice(0, 4) ? { year: "numeric" } : {}),
      })
    : "No deadline";
}
import { localTasks } from "../lib/model.mjs";
type Nano = {
  availability: () => Promise<string>;
  create: (options?: object) => Promise<{ destroy: () => void }>;
};
const nano = () =>
  (globalThis as typeof globalThis & { LanguageModel?: Nano }).LanguageModel;
const key = "minute.v1";
export default function Page() {
  const [tasks, T] = useState<Task[]>([]),
    [meetings, M] = useState<Meeting[]>([]),
    [history, H] = useState(false),
    [notes, N] = useState(""),
    [draft, D] = useState<Task[]>([]),
    [mode, A] = useState(""),
    [busy, B] = useState(false),
    [msg, G] = useState(""),
    [filter, F] = useState(""),
    [saved, S] = useState(true);
  const [ai, setAI] = useState("checking");
  useEffect(() => {
    nano()
      ?.availability()
      .then(setAI)
      .catch(() => setAI("unavailable"));
    if (!nano()) setAI("unavailable");
  }, []);
  async function enable() {
    setAI("installing");
    try {
      const session = await nano()!.create({
        signal: AbortSignal.timeout(600000),
      });
      session.destroy();
      setAI("available");
    } catch {
      setAI("downloadable");
      G("Model setup failed. You can still extract tasks.");
    }
  }
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    try {
      const data = JSON.parse(localStorage.getItem(key) || "null");
      if (data) {
        T(data.tasks);
        M(data.meetings);
      } else
        T(
          examples.map(([title, owner, n], i) => ({
            ...blank(states[i < 3 ? 0 : i < 5 ? 1 : 2]),
            title: String(title),
            owner: String(owner),
            deadline: day(Number(n)),
            demo: true,
          })),
        );
    } catch {
      S(false);
    }
  }, []);
  function commit(next: Task[], log = meetings) {
    T(next);
    M(log);
    try {
      localStorage.setItem(key, JSON.stringify({ tasks: next, meetings: log }));
      S(true);
    } catch {
      S(false);
    }
  }
  function open(items: Task[], type = "") {
    D(items);
    A(type);
    dialog.current?.showModal();
  }
  async function extract() {
    B(true);
    G("");
    const today = day();
    let result: { tasks: Partial<Task>[]; mode: string } | undefined;
    let fallback = "";
    const model = nano();
    if (model && ai !== "installing") {
      try {
        const availability = await model.availability();
        setAI(availability);
        if (availability === "available") {
          G("Extracting with Gemini Nano…");
          const tasks = await localTasks(model, notes, today);
          result = { tasks, mode: "Gemini Nano · On device" };
        } else fallback = "Gemini Nano: " + availability;
      } catch (error) {
        fallback =
          error instanceof Error &&
          error.message.startsWith("Gemini Nano failed during")
            ? error.message
            : "Gemini Nano availability check failed";
      }
    } else
      fallback = model
        ? "Gemini Nano is installing"
        : "Gemini Nano API unavailable";
    if (!result) {
      G(fallback + ". Trying the server…");
      try {
        const r = await fetch("/api/extract", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notes, today }),
          signal: AbortSignal.timeout(10000),
        });
        const data = (await r.json()) as {
          tasks: Partial<Task>[];
          mode: string;
        };
        if (!r.ok || !Array.isArray(data.tasks)) throw Error();
        result = data;
      } catch {
        result = { tasks: parse(notes, today), mode: "Offline rules" };
      }
      result.mode += " · " + fallback;
    }
    G("");
    B(false);
    if (!result.tasks.length)
      return G(
        result.mode +
          " · No actions found. Try “Priya will send the report by Friday” or add a task manually.",
      );
    open(
      result.tasks.map((t) => ({ ...blank(), ...t })),
      result.mode,
    );
  }
  const demo = tasks.some((t) => t.demo),
    visible = tasks.filter(
      (t) => !filter || (t.owner || "Unassigned") === filter,
    );
  const done = visible.filter((t) => t.status === states[2]).length;
  const editing = tasks.some((t) => t.id === draft[0]?.id);
  function save() {
    const rows = draft.map((t) => ({
      ...t,
      title: t.title.trim(),
      owner: t.owner.trim(),
      demo: false,
    }));
    if (mode) {
      commit(
        [...rows, ...tasks.filter((t) => !t.demo)],
        [
          {
            notes,
            time: new Date().toLocaleString(),
            ids: rows.map((t) => t.id),
          },
          ...meetings,
        ],
      );
      N("");
    } else
      commit(
        editing
          ? tasks.map((t) => (t.id === rows[0].id ? rows[0] : t))
          : [...rows, ...tasks],
      );
    F("");
    dialog.current?.close();
  }
  return (
    <>
      <header>
        <nav>
          <strong>
            <img src="/favicon.svg" width="35" alt="" />
            Minute
          </strong>
          <button className={!history ? "active" : ""} onClick={() => H(false)}>
            <PanelsTopLeft />
            Action board
          </button>
          <button
            disabled={busy}
            className={history ? "active" : ""}
            onClick={() => H(true)}
          >
            <History />
            History
          </button>
          <small>
            <CloudCheck />
            {saved ? "Saved locally" : "Storage unavailable"}
          </small>
        </nav>
      </header>
      <main>
        {history ? (
          <>
            <h1>Meeting history</h1>
            <button onClick={() => H(false)}>
              <ArrowLeft />
              Back to board
            </button>
            {!meetings.length && (
              <p>Meetings appear here once you add extracted tasks.</p>
            )}
            {meetings.map((m, i) => (
              <section key={i}>
                <b>{m.time}</b>
                <pre>{m.notes}</pre>
                {tasks
                  .filter((t) => m.ids.includes(t.id))
                  .map((t) => (
                    <p key={t.id}>
                      {t.status} · {t.title} · {t.owner || "Unassigned"}
                    </p>
                  ))}
              </section>
            ))}
          </>
        ) : (
          <>
            <div className="intro">
              <h1>Meeting Action Tracker</h1>
              <p>Turn meeting notes into tasks and keep your team on track.</p>
              <svg
                className="plane"
                viewBox="0 0 310 102"
                fill="none"
                stroke="#22684d"
                strokeWidth="1.5"
              >
                <path
                  d="M4 72C64 36 136 105 157 68C176 34 116 36 132 65S209 72 232 40"
                  strokeDasharray="5 5"
                />
                <g strokeLinejoin="round" strokeWidth="2">
                  <path fill="#b4e7a1" d="M213 33L298 8L265 73L245 49Z" />
                  <path fill="#73bf86" d="M245 49L298 8L236 45L234 65Z" />
                  <path fill="#236648" d="M234 65L245 49L251 56Z" />
                </g>
                <path d="M212 14l7 8m4-17 2 12m56 48 8 5m-5-14 11 2" />
              </svg>
            </div>
            <section>
              <div className="row">
                <h2>
                  <FileText />
                  Meeting notes
                </h2>
                <button
                  className="link"
                  disabled={busy}
                  onClick={() => {
                    N(sample);
                    G("");
                  }}
                >
                  <ClipboardList />
                  Try sample notes
                </button>
              </div>
              <textarea
                disabled={busy}
                maxLength={12000}
                value={notes}
                onChange={(e) => {
                  N(e.target.value);
                  G("");
                }}
                aria-label="Meeting notes"
                placeholder={
                  "Paste or type your meeting notes here…\nExample: Alex will share the project brief by Friday."
                }
              />
              <div className="row">
                <div className="muted" aria-live="polite">
                  {ai === "available" && !busy && <b>Gemini Nano ready · </b>}
                  {["downloadable", "downloading"].includes(ai) && (
                    <button className="link" disabled={busy} onClick={enable}>
                      Enable Gemini Nano (large download)
                    </button>
                  )}
                  {ai === "installing" && <b>Setting up Gemini Nano… </b>}
                  {msg ||
                    (notes
                      ? notes.length + " / 12,000 characters"
                      : "Include names and deadlines for best results.")}
                </div>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() =>
                    notes.trim()
                      ? extract()
                      : G("Enter meeting notes or try the sample first.")
                  }
                >
                  <Sparkles />
                  {busy ? "Extracting…" : "Extract tasks"}
                </button>
              </div>
            </section>
            <div className="row toolbar">
              <h2>Task board</h2>
              <div className="progress">
                <i
                  style={{ width: (100 * done) / (visible.length || 1) + "%" }}
                />
              </div>
              <span className="muted">
                {done} of {visible.length} completed
              </span>
              <label className="control">
                <SlidersHorizontal />
                {filter || "Filter"}
                <select
                  aria-label="Filter by owner"
                  value={filter}
                  onChange={(e) => F(e.target.value)}
                >
                  <option value="">All owners</option>
                  {Array.from(
                    new Set(tasks.map((t) => t.owner || "Unassigned")),
                  ).map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </label>
              <button className="outline" onClick={() => open([blank()])}>
                <Plus />
                Add task
              </button>
            </div>
            <div className="grid">
              {states.map((s, index) => {
                const list = visible.filter((t) => t.status === s),
                  Icon = [CircleDashed, CircleDotDashed, CircleCheck][index];
                return (
                  <article
                    key={s}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const id = e.dataTransfer.getData("text/plain");
                      commit(
                        tasks.map((t) =>
                          t.id === id ? { ...t, status: s } : t,
                        ),
                      );
                    }}
                  >
                    <div className="row">
                      <Icon />
                      <b>{s}</b>
                      <em>{list.length}</em>
                      <button
                        aria-label={"Add task to " + s}
                        onClick={() => open([blank(s)])}
                      >
                        <Plus />
                      </button>
                    </div>
                    {list.map((t) => (
                      <button
                        key={t.id}
                        className="card"
                        draggable
                        onDragStart={(e) =>
                          e.dataTransfer.setData("text/plain", t.id)
                        }
                        onClick={() => open([t])}
                      >
                        <span className="row">
                          <b>{t.title}</b>
                          <Ellipsis />
                        </span>
                        <span className="row meta">
                          <span
                            className={
                              "avatar a" + ((t.owner.charCodeAt(0) || 0) % 5)
                            }
                          >
                            {t.owner ? (
                              t.owner
                                .split(/\s+/)
                                .slice(0, 2)
                                .map((w) => w[0])
                                .join("")
                                .toUpperCase()
                            ) : (
                              <UserRound />
                            )}
                          </span>
                          <span>{t.owner || "Unassigned"}</span>
                          <time
                            className={
                              index !== 2 && t.deadline && t.deadline < day()
                                ? "late"
                                : ""
                            }
                          >
                            <CalendarDays />
                            {fmt(t.deadline)}
                          </time>
                        </span>
                      </button>
                    ))}
                    {!list.length && (
                      <button
                        className="empty"
                        onClick={() => open([blank(s)])}
                      >
                        <Plus />
                        Add task
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
            {demo && (
              <button
                className="clear"
                onClick={() => {
                  commit(tasks.filter((t) => !t.demo));
                  F("");
                }}
              >
                Clear sample tasks
              </button>
            )}
          </>
        )}
      </main>
      <dialog ref={dialog}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="row">
            <h2>
              {mode ? "Review tasks" : editing ? "Edit task" : "Add task"}
            </h2>
            <button
              type="button"
              aria-label="Close"
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          {mode && (
            <p>
              {mode} · Check the details before adding tasks.
              {demo ? " Sample tasks will be replaced." : ""}
            </p>
          )}
          {draft.map((t, i) => {
            function update(field: string, value: string) {
              D(draft.map((r) => (r === t ? { ...r, [field]: value } : r)));
            }
            return (
              <fieldset key={t.id}>
                <label>
                  Task
                  <input
                    required
                    pattern=".*\S.*"
                    autoFocus={i === 0}
                    value={t.title}
                    onChange={(e) => update("title", e.target.value)}
                  />
                </label>
                <div className="fields">
                  <label>
                    Owner
                    <input
                      placeholder="Unassigned"
                      value={t.owner}
                      onChange={(e) => update("owner", e.target.value)}
                    />
                  </label>
                  <label>
                    Deadline
                    <input
                      type="date"
                      value={t.deadline}
                      onChange={(e) => update("deadline", e.target.value)}
                    />
                  </label>
                  <label>
                    Status
                    <select
                      value={t.status}
                      onChange={(e) => update("status", e.target.value)}
                    >
                      {states.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                </div>
                {(editing || mode) && (
                  <button
                    type="button"
                    className="late"
                    onClick={() => {
                      if (editing) {
                        commit(tasks.filter((r) => r.id !== t.id));
                        F("");
                      }
                      if (draft.length === 1) dialog.current?.close();
                      D(draft.filter((r) => r !== t));
                    }}
                  >
                    <Trash2 />
                    {editing ? "Delete task" : "Remove"}
                  </button>
                )}
              </fieldset>
            );
          })}
          <div className="row">
            {mode && (
              <button type="button" onClick={() => D([...draft, blank()])}>
                <Plus />
                Add another
              </button>
            )}
            <button
              className="primary"
              disabled={!draft.length || draft.some((t) => !t.title.trim())}
            >
              {mode ? "Add to board" : editing ? "Save changes" : "Add task"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
