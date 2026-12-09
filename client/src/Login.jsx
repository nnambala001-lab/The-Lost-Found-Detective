import React, { useState } from "react";
import { ScanSearch, Lock, UserPlus, LogIn } from "lucide-react";
import { api } from "./main";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function Login({ onAuth }) {
  const [mode, setMode] = useState("login"),
    [form, setForm] = useState({ name: "", email: "", password: "" }),
    [touched, setTouched] = useState({}),
    [attempted, setAttempted] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const isRegister = mode === "register";
  const errors = {};
  if (isRegister && form.name.trim().length < 2)
    errors.name = "Full name is compulsory (at least 2 characters).";
  if (!EMAIL_RE.test(form.email.trim()))
    errors.email = "A valid email address is compulsory.";
  if (isRegister ? form.password.length < 6 : form.password.length < 1)
    errors.password = isRegister
      ? "Password must be at least 6 characters."
      : "Password is compulsory.";
  const valid = Object.keys(errors).length === 0;
  const showErr = (k) => (attempted || touched[k]) && errors[k];
  const update = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setError("");
  };
  const blur = (k) => () => setTouched((t) => ({ ...t, [k]: true }));
  return (
    <div className="auth-shell">
      <section className="auth-panel">
        <div className="auth-hero">
          <div className="brand auth-brand">
            <span className="brand-icon">
              <ScanSearch />
            </span>
            Tracework
          </div>
          <small>
            <span className="live" /> LOST &amp; FOUND INTELLIGENCE
          </small>
          <h1>
            Verify before you hand back<span>.</span>
          </h1>
          <p>
            Sign in or create an investigator account to file lost and found
            reports, run Gemini evidence matching, and track private ownership
            checks.
          </p>
        </div>
        <div className="auth-card">
          <div className="tabs auth-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={!isRegister}
              aria-pressed={!isRegister}
              onClick={() => {
                setMode("login");
                setAttempted(false);
                setError("");
              }}
            >
              <LogIn size={15} /> Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isRegister}
              aria-pressed={isRegister}
              onClick={() => {
                setMode("register");
                setAttempted(false);
                setError("");
              }}
            >
              <UserPlus size={15} /> Create account
            </button>
          </div>
          <h2>{isRegister ? "Create your account" : "Sign in to Case Desk"}</h2>
          <p className="auth-sub">All fields marked * are compulsory.</p>
          <form
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              setAttempted(true);
              if (!valid) return;
              setBusy(true);
              setError("");
              try {
                const payload = isRegister
                  ? {
                      name: form.name.trim(),
                      email: form.email.trim(),
                      password: form.password,
                    }
                  : { email: form.email.trim(), password: form.password };
                const res = await api(
                  isRegister ? "auth/register" : "auth/login",
                  payload,
                );
                onAuth(res.user);
              } catch (err) {
                setError(err.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {isRegister && (
              <label>
                Full name <span className="req">*</span>
                <input
                  type="text"
                  name="name"
                  required
                  minLength={2}
                  maxLength={80}
                  value={form.name}
                  onChange={update("name")}
                  onBlur={blur("name")}
                  aria-invalid={Boolean(showErr("name"))}
                  placeholder="Alex Jordan"
                />
                {showErr("name") && (
                  <span className="field-error">{errors.name}</span>
                )}
              </label>
            )}
            <label>
              Email address <span className="req">*</span>
              <input
                type="email"
                name="email"
                required
                maxLength={254}
                value={form.email}
                onChange={update("email")}
                onBlur={blur("email")}
                aria-invalid={Boolean(showErr("email"))}
                placeholder="you@example.com"
              />
              {showErr("email") && (
                <span className="field-error">{errors.email}</span>
              )}
            </label>
            <label>
              Password <span className="req">*</span>
              <input
                type="password"
                name="password"
                required
                minLength={isRegister ? 6 : 1}
                maxLength={128}
                value={form.password}
                onChange={update("password")}
                onBlur={blur("password")}
                aria-invalid={Boolean(showErr("password"))}
                placeholder={
                  isRegister ? "At least 6 characters" : "Enter your password"
                }
              />
              {showErr("password") && (
                <span className="field-error">{errors.password}</span>
              )}
            </label>
            {error && (
              <p className="form-alert" role="alert">
                {error}
              </p>
            )}
            <button className="primary auth-submit" disabled={busy || !valid}>
              <Lock size={15} />
              {busy
                ? "Please wait…"
                : isRegister
                  ? "Create account & enter"
                  : "Sign in"}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
