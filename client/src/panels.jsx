import React, { useEffect, useRef, useState } from "react";
import { X, GitMerge } from "lucide-react";
import { api } from "./main";
export function Dialog({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={close} aria-label={title}>
      <div className="dialog-top">
        <h2>{title}</h2>
        <button aria-label="Close dialog" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Report({ onDone }) {
  const [photo, P] = useState(""),
    [busy, B] = useState(false),
    [error, E] = useState("");
  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo);
    },
    [photo],
  );
  const fields = [
    ["title", "Item title"],
    ["location", "Location"],
    ["zone", "Zone or district"],
    ["time", "When was it lost or found?", "datetime-local"],
    ["name", "Reporter name"],
    ["email", "Contact email", "email"],
  ];
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        data.set("time", new Date(data.get("time")).toISOString());
        if (!data.get("image")?.size) data.delete("image");
        B(true);
        E("");
        try {
          await api("items", data);
          await onDone();
        } catch (e) {
          E(e.message);
        } finally {
          B(false);
        }
      }}
    >
      <p>
        Public reports show only the item title, location, and date. Keep
        identifying marks private.
      </p>
      <label>
        Report type
        <select name="type">
          <option>LOST</option>
          <option>FOUND</option>
        </select>
      </label>
      <div className="form-grid">
        {fields.map(([n, l, t]) => (
          <label key={n}>
            {l}
            <input
              required
              type={t || "text"}
              name={n}
              minLength={2}
              maxLength={
                n === "title"
                  ? 80
                  : n === "zone"
                    ? 60
                    : n === "email"
                      ? 254
                      : 100
              }
            />
          </label>
        ))}
      </div>
      <label>
        Description
        <textarea required minLength={2} maxLength={1000} name="description" />
      </label>
      <label>
        Private identifying details
        <textarea
          required
          minLength={2}
          maxLength={500}
          name="details"
          placeholder="Distinctive details only the owner would know"
        />
      </label>
      <label>
        Photo (optional, under 5 MB)
        <input
          type="file"
          name="image"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const f = e.target.files[0];
            if (f?.size >= 5242880) {
              e.target.value = "";
              E("Photo must be under 5 MB.");
              P("");
            } else P(f ? URL.createObjectURL(f) : "");
          }}
        />
      </label>
      {photo && (
        <img className="thumbnail" alt="Selected item preview" src={photo} />
      )}
      <p>
        Submission sends item evidence, but not your contact details, to Gemini.
        Use this browser to access your matches.
      </p>
      <p role="status">
        {busy ? "Analyzing evidence and checking reports…" : error}
      </p>
      <button className="primary" disabled={busy}>
        Submit report
      </button>
    </form>
  );
}
export function Matches({ leads, refresh, message }) {
  const [active, A] = useState(null),
    [busy, B] = useState(false),
    [reason, R] = useState("");
  const m = leads.find((x) => x.id === active);
  async function act(path, body = {}) {
    B(true);
    R("");
    try {
      const r = await api(path, body);
      await refresh();
      R(r?.reason || "");
    } catch (e) {
      R(e.message);
      message(e.message);
    } finally {
      B(false);
    }
  }
  return (
    <section>
      <small className="eyebrow">MATCHING DESK</small>
      <h1>My matches</h1>
      <p>
        Review potential links and verify ownership before exchanging contact
        details.
      </p>
      <aside>
        <GitMerge />
        <div>
          <h3>Sample investigation</h3>
          <p>
            Try a fictional headphone case without a Gemini key. Sample owner
            notes: initials AJ, blue star sticker.
          </p>
        </div>
        <button className="outline" disabled={busy} onClick={() => act("demo")}>
          Load sample
        </button>
      </aside>
      {leads.map((x) => (
        <article className="entry" key={x.id}>
          <div>
            <small>
              {x.demo ? "SAMPLE MATCH" : "POTENTIAL MATCH"} · {x.score}%
            </small>
            <h3>{x.title}</h3>
            <p>{x.state}</p>
          </div>
          <button
            className="outline"
            onClick={() => {
              A(x.id);
              R("");
            }}
          >
            Review match
          </button>
        </article>
      ))}
      {!leads.length && (
        <p className="empty">No matches for this browser yet.</p>
      )}
      {m && (
        <Dialog title={m.title} close={() => A(null)}>
          <p>{m.explanation}</p>
          <small>CASE HISTORY</small>
          <p>{m.events.map((e) => e.state).join(" → ")}</p>
          {m.claimant && m.state === "DETECTED" && (
            <button
              className="primary"
              disabled={busy}
              onClick={() => act(`matches/${m.id}/begin`)}
            >
              Begin verification
            </button>
          )}
          {m.claimant && m.state === "VERIFYING" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                act(`matches/${m.id}/verify`, {
                  answers: [...new FormData(e.currentTarget).values()],
                });
              }}
            >
              {m.questions.map((q, i) => (
                <label key={q}>
                  {q}
                  <input name={"a" + i} required maxLength={400} />
                </label>
              ))}
              <button className="primary" disabled={busy}>
                Verify answers
              </button>
            </form>
          )}
          {m.contact && (
            <>
              <h3>Recovery handoff</h3>
              <p>
                Arrange collection at a staffed public desk. Never send money or
                personal ID.
              </p>
              <p>
                {m.contact.name} · {m.contact.email}
              </p>
              {m.state === "VERIFIED" && (
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => act(`matches/${m.id}/recover`)}
                >
                  Mark as recovered
                </button>
              )}
            </>
          )}
          <p role="status">{busy ? "Checking case…" : reason}</p>
        </Dialog>
      )}
    </section>
  );
}
