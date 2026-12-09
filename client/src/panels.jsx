import React, { useEffect, useRef, useState } from "react";
import { X, GitMerge } from "lucide-react";
import { api } from "./main";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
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
function validateReport(v) {
  const errors = {};
  if (!["LOST", "FOUND"].includes(v.type))
    errors.type = "Report type is compulsory.";
  if (v.title.trim().length < 2)
    errors.title = "Item title is compulsory (at least 2 characters).";
  if (v.location.trim().length < 2)
    errors.location = "Location is compulsory (at least 2 characters).";
  if (v.zone.trim().length < 2)
    errors.zone = "Zone or district is compulsory (at least 2 characters).";
  const ts = Date.parse(v.time);
  if (!v.time || Number.isNaN(ts))
    errors.time = "Date and time are compulsory.";
  else if (ts > Date.now() + 60000)
    errors.time = "Time cannot be in the future.";
  if (v.name.trim().length < 2)
    errors.name = "Reporter name is compulsory (at least 2 characters).";
  if (!EMAIL_RE.test(v.email.trim()))
    errors.email = "A valid contact email is compulsory.";
  if (v.description.trim().length < 2)
    errors.description = "Description is compulsory (at least 2 characters).";
  if (v.details.trim().length < 2)
    errors.details =
      "Private identifying details are compulsory (at least 2 characters).";
  return { valid: Object.keys(errors).length === 0, errors };
}
export function Report({ onDone, user }) {
  const [form, setForm] = useState({
      type: "LOST",
      title: "",
      location: "",
      zone: "",
      time: "",
      name: user?.name || "",
      email: user?.email || "",
      description: "",
      details: "",
    }),
    [file, setFile] = useState(null),
    [photo, P] = useState(""),
    [touched, setTouched] = useState({}),
    [attempted, setAttempted] = useState(false),
    [busy, B] = useState(false),
    [error, E] = useState("");
  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo);
    },
    [photo],
  );
  const fields = [
    ["title", "Item title", "text", 80],
    ["location", "Location", "text", 100],
    ["zone", "Zone or district", "text", 60],
    ["time", "When was it lost or found?", "datetime-local", 100],
    ["name", "Reporter name", "text", 100],
    ["email", "Contact email", "email", 254],
  ];
  const { valid, errors } = validateReport(form);
  const showErr = (k) => (attempted || touched[k]) && errors[k];
  const update = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    E("");
  };
  const blur = (k) => () => setTouched((t) => ({ ...t, [k]: true }));
  return (
    <form
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        setAttempted(true);
        if (!valid) {
          E("Please complete all compulsory fields (*) before submitting.");
          return;
        }
        const data = new FormData();
        data.set("type", form.type);
        data.set("title", form.title.trim());
        data.set("location", form.location.trim());
        data.set("zone", form.zone.trim());
        data.set("time", new Date(form.time).toISOString());
        data.set("name", form.name.trim());
        data.set("email", form.email.trim());
        data.set("description", form.description.trim());
        data.set("details", form.details.trim());
        if (file) data.set("image", file);
        B(true);
        E("");
        try {
          await api("items", data);
          await onDone();
        } catch (err) {
          E(err.message);
        } finally {
          B(false);
        }
      }}
    >
      <p>
        Public reports show only the item title, location, and date. Keep
        identifying marks private. All fields marked{" "}
        <span className="req">*</span> are compulsory.
      </p>
      <label>
        Report type <span className="req">*</span>
        <select name="type" value={form.type} onChange={update("type")}>
          <option>LOST</option>
          <option>FOUND</option>
        </select>
      </label>
      <div className="form-grid">
        {fields.map(([n, l, t, max]) => (
          <label key={n}>
            {l} <span className="req">*</span>
            <input
              required
              type={t}
              name={n}
              minLength={t === "datetime-local" ? undefined : 2}
              maxLength={max}
              value={form[n]}
              onChange={update(n)}
              onBlur={blur(n)}
              aria-invalid={Boolean(showErr(n))}
            />
            {showErr(n) && <span className="field-error">{errors[n]}</span>}
          </label>
        ))}
      </div>
      <label>
        Description <span className="req">*</span>
        <textarea
          required
          minLength={2}
          maxLength={1000}
          name="description"
          value={form.description}
          onChange={update("description")}
          onBlur={blur("description")}
          aria-invalid={Boolean(showErr("description"))}
          placeholder="Color, brand, size, and where it was last seen"
        />
        {showErr("description") && (
          <span className="field-error">{errors.description}</span>
        )}
      </label>
      <label>
        Private identifying details <span className="req">*</span>
        <textarea
          required
          minLength={2}
          maxLength={500}
          name="details"
          value={form.details}
          onChange={update("details")}
          onBlur={blur("details")}
          aria-invalid={Boolean(showErr("details"))}
          placeholder="Distinctive details only the owner would know"
        />
        {showErr("details") && (
          <span className="field-error">{errors.details}</span>
        )}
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
              setFile(null);
              P("");
            } else {
              setFile(f || null);
              P(f ? URL.createObjectURL(f) : "");
            }
          }}
        />
      </label>
      {photo && (
        <img className="thumbnail" alt="Selected item preview" src={photo} />
      )}
      <p>
        Submission sends item evidence, but not your contact details, to Gemini.
        Use this account to access your matches.
      </p>
      {!valid && (
        <p className="field-error">
          Fill all compulsory boxes (*) above before submitting.
        </p>
      )}
      <p role="status">
        {busy ? "Analyzing evidence and checking reports…" : error}
      </p>
      <button className="primary" disabled={busy || !valid}>
        Submit report
      </button>
    </form>
  );
}
export function Matches({ leads, refresh, message }) {
  const [active, A] = useState(null),
    [answers, setAnswers] = useState([]),
    [busy, B] = useState(false),
    [reason, R] = useState("");
  const m = leads.find((x) => x.id === active);
  useEffect(() => {
    setAnswers(m?.questions ? m.questions.map(() => "") : []);
  }, [m?.id, m?.state]);
  const allAnswered =
    m?.questions?.length > 0 &&
    answers.length === m.questions.length &&
    answers.every((a) => a.trim().length > 0);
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
        <p className="empty">No matches for this account yet.</p>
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
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                if (!allAnswered) {
                  R("All verification answers are compulsory.");
                  return;
                }
                act(`matches/${m.id}/verify`, {
                  answers: answers.map((a) => a.trim()),
                });
              }}
            >
              {m.questions.map((q, i) => (
                <label key={q}>
                  {q} <span className="req">*</span>
                  <input
                    name={"a" + i}
                    required
                    maxLength={400}
                    value={answers[i] ?? ""}
                    onChange={(e) =>
                      setAnswers((prev) =>
                        prev.map((val, idx) =>
                          idx === i ? e.target.value : val,
                        ),
                      )
                    }
                  />
                </label>
              ))}
              <button className="primary" disabled={busy || !allAnswered}>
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
