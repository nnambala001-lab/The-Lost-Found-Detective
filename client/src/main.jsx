import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import useSWR from "swr";
import {
  ScanSearch,
  LayoutDashboard,
  GitMerge,
  Bell,
  Plus,
  ArrowUpRight,
  FolderOpen,
  Search,
  MapPin,
  Clock3,
  ScanLine,
  SearchX,
  PackageCheck,
  ChevronRight,
  Inbox,
  Camera,
  LogOut,
} from "lucide-react";
import { Dialog, Report, Matches } from "./panels";
import { Login } from "./Login";
import "./style.css";
export async function api(path, body) {
  const res = await fetch(
    "/api/" + path,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: {
            "X-Case-Action": "desk",
            ...(body instanceof FormData
              ? {}
              : { "Content-Type": "application/json" }),
          },
          body: body instanceof FormData ? body : JSON.stringify(body),
        },
  );
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    throw Error(e.error || `Request failed (${res.status})`);
  }
  return res.headers.get("content-type")?.includes("json") ? res.json() : null;
}
const stamp = (id) => "TW–" + String(id).padStart(4, "0");
const date = (t) =>
  new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });
function Radar() {
  return (
    <div className="radar" aria-hidden="true">
      <div className="scope">
        <i />
        <i />
        <i />
        <b />
        <em />
        <span />
        <strong />
      </div>
      <small>SCAN FIELD / 04</small>
    </div>
  );
}
function Card({ i, onClick }) {
  return (
    <article className="card">
      <button className="case-link" onClick={onClick}>
        <div className="photo">
          {i.photo ? <img src={i.photo} alt="" /> : <Camera size={40} />}
          <span className={"pill " + i.type}>
            <i />
            {i.type}
          </span>
        </div>
        <div className="card-body">
          <small>{stamp(i.id)}</small>
          <h3>{i.title}</h3>
          <p>
            <MapPin size={14} />
            {i.location}
          </p>
          <div className="card-foot">
            <span>
              <Clock3 size={13} />
              {date(i.time)}
            </span>
            <ArrowUpRight size={16} />
          </div>
        </div>
      </button>
    </article>
  );
}
function Desk({ user, onLogout }) {
  const [tab, go] = useState("Overview"),
    [modal, setModal] = useState(null),
    [filter, F] = useState("All cases"),
    [query, Q] = useState(""),
    [search, S] = useState(false),
    [msg, M] = useState("");
  const items = useSWR("items", api);
  const matches = useSWR(items.data ? "matches" : null, api, {
      refreshInterval: 15000,
    }),
    notices = useSWR(items.data ? "notices" : null, api, {
      refreshInterval: 15000,
    });
  const rows = items.data || [],
    leads = matches.data || [],
    alerts = notices.data || [];
  const refresh = () =>
    Promise.all([items.mutate(), matches.mutate(), notices.mutate()]);
  const shown = rows.filter(
    (i) =>
      (filter === "All cases" || filter.toUpperCase() === i.type) &&
      `${i.title} ${i.location}`.toLowerCase().includes(query.toLowerCase()),
  );
  const nav = (v) => {
    go(v);
    M("");
  };
  return (
    <>
      <header>
        <div className="brand">
          <span className="brand-icon">
            <ScanSearch />
          </span>
          Tracework
        </div>
        <nav>
          {[
            ["Overview", LayoutDashboard],
            ["Matches", GitMerge],
            ["Notifications", Bell],
          ].map(([t, I]) => (
            <button
              className={tab === t ? "active" : ""}
              key={t}
              onClick={() => nav(t)}
            >
              <I size={16} />
              {t}
              {t === "Notifications" && alerts.some((a) => a.unread) ? (
                <b>{alerts.filter((a) => a.unread).length}</b>
              ) : null}
            </button>
          ))}
        </nav>
        <div className="header-actions">
          <span className="user-chip" title={user.email}>
            {user.name}
          </span>
          <button className="primary report" onClick={() => setModal("report")}>
            <Plus size={16} /> Report item
          </button>
          <button
            className="outline logout-btn"
            onClick={onLogout}
            title="Sign out"
          >
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </header>
      <main>
        <div className="crumb">
          <span>WORKSPACE</span>
          <ChevronRight size={13} />
          {tab.toUpperCase()}
        </div>
        {tab === "Overview" ? (
          <>
            <section className="hero">
              <div className="hero-copy">
                <small>
                  <span className="live" /> OPERATIONS CONSOLE
                </small>
                <h1>
                  Case overview<span>.</span>
                </h1>
                <p>Your command center for lost and found investigations.</p>
              </div>
              <Radar />
            </section>
            <section className="metrics" aria-label="Case statistics">
              {[
                ["Total reports", rows.length, FolderOpen],
                [
                  "Lost items",
                  rows.filter((i) => i.type === "LOST").length,
                  SearchX,
                ],
                [
                  "Found items",
                  rows.filter((i) => i.type === "FOUND").length,
                  PackageCheck,
                ],
                ["My matches", leads.length, GitMerge],
              ].map(([label, n, Icon]) => (
                <div key={label}>
                  <section>
                    <small>{label}</small>
                    <strong>{items.data ? n : "—"}</strong>
                  </section>
                  <span>
                    <Icon size={19} />
                  </span>
                </div>
              ))}
            </section>
            <section>
              <div className="section-title">
                <div>
                  <small className="eyebrow">
                    <span /> EVIDENCE INDEX
                  </small>
                  <h2>Case board</h2>
                </div>
                <span className="count">{rows.length} reports on file</span>
              </div>
              <div className="toolbar">
                <div className="tabs">
                  {["All cases", "Lost", "Found"].map((t) => (
                    <button
                      key={t}
                      onClick={() => F(t)}
                      aria-pressed={filter === t}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <button
                  className="outline"
                  onClick={() => S(!search)}
                  aria-expanded={search}
                >
                  <Search size={15} /> Search
                </button>
              </div>
              {search && (
                <label className="searchbox">
                  Search case board
                  <input
                    autoFocus
                    value={query}
                    onChange={(e) => Q(e.target.value)}
                    placeholder="Item or location"
                  />
                </label>
              )}
              <div className="cards">
                {shown.map((i) => (
                  <Card key={i.id} i={i} onClick={() => setModal(i)} />
                ))}
              </div>
              {!shown.length && (
                <p role="status">
                  {items.error
                    ? "Cannot load reports. Please refresh."
                    : items.isLoading
                      ? "Loading case files…"
                      : "No cases match this search."}
                </p>
              )}
            </section>
          </>
        ) : tab === "Matches" ? (
          <Matches leads={leads} refresh={refresh} message={M} />
        ) : (
          <section>
            <small className="eyebrow">ACTIVITY LOG</small>
            <h1>Notifications</h1>
            {alerts.length ? (
              <>
                <button
                  className="outline"
                  onClick={async () => {
                    try {
                      await api("notices/read", {});
                      await refresh();
                    } catch (e) {
                      M(e.message);
                    }
                  }}
                >
                  Mark all read
                </button>
                {alerts.map((a) => (
                  <article className="entry" key={a.id}>
                    <Bell size={18} />
                    {a.message}
                    {!!a.unread && <small>NEW</small>}
                  </article>
                ))}
              </>
            ) : (
              <p className="empty">
                <Inbox /> No notifications yet. Updates on your reports will
                appear here.
              </p>
            )}
          </section>
        )}
        <p role="status" aria-live="polite">
          {msg}
        </p>
      </main>
      <footer>
        <ScanLine size={16} /> Tracework <span>Lost &amp; Found Intelligence</span>
      </footer>
      {modal === "report" && (
        <Dialog title="Report an item" close={() => setModal(null)}>
          <Report
            user={user}
            onDone={async () => {
              setModal(null);
              nav("Overview");
              M("Report filed. Matching complete.");
              await refresh();
            }}
          />
        </Dialog>
      )}
      {typeof modal === "object" && modal && (
        <Dialog title={modal.title} close={() => setModal(null)}>
          {modal.photo && (
            <img className="detail-photo" src={modal.photo} alt={modal.title} />
          )}
          <p>
            {stamp(modal.id)} · {modal.type} · {modal.status}
          </p>
          <p>
            {modal.location} · {date(modal.time)}
          </p>
          <p>
            {modal.demo
              ? "Sample case for exploring the evidence board."
              : "Identifying details and reporter contacts are private."}
          </p>
          <button className="primary" onClick={() => setModal("report")}>
            File a related report
          </button>
        </Dialog>
      )}
    </>
  );
}
function App() {
  const session = useSWR("auth/me", api, { revalidateOnFocus: false });
  const user = session.data?.user || null;
  if (session.isLoading) {
    return (
      <div className="auth-shell">
        <p className="empty">Loading Tracework Case Desk…</p>
      </div>
    );
  }
  if (!user) {
    return (
      <Login
        onAuth={(nextUser) => {
          session.mutate({ user: nextUser }, false);
        }}
      />
    );
  }
  return (
    <Desk
      user={user}
      onLogout={async () => {
        await api("auth/logout", {}).catch(() => null);
        await session.mutate({ user: null }, false);
      }}
    />
  );
}
createRoot(document.getElementById("root")).render(<App />);
