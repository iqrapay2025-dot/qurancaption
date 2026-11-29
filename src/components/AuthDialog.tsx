"use client";

import { Eye, EyeOff, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { appFetch, type AppUser } from "../lib/app/client";

export type AuthMode = "signup" | "login" | "forgot" | "reset";

const TITLES: Record<AuthMode, string> = {
  signup: "Create your free account",
  login: "Welcome back",
  forgot: "Reset your password",
  reset: "Choose a new password",
};

const field = "w-full rounded-sm border border-border bg-background px-3 py-2.5 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";

export default function AuthDialog({ mode: initial, reason, resetToken, initialError, onClose, onAuthed }: {
  mode: AuthMode; reason?: string; resetToken?: string; initialError?: string | null; onClose: () => void; onAuthed: (u: AppUser) => void;
}) {
  const [mode, setMode] = useState<AuthMode>(initial);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [showPassword, setShowPassword] = useState(false);
  const [sent, setSent] = useState(false);

  const switchTo = (m: AuthMode) => { setMode(m); setError(null); setSent(false); };

  const startGoogleAuth = () => {
    if (busy || googleBusy) return;
    setGoogleBusy(true);
    setError(null);
    const returnTo =
      typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search}${window.location.hash}`
        : "/";
    window.location.href = `/api/app/auth/google?returnTo=${encodeURIComponent(returnTo)}`;
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    if (mode === "forgot") {
      const r = await appFetch("/api/app/auth/forgot", { body: { email } });
      setBusy(false);
      if (r.ok) setSent(true); else setError(r.error);
      return;
    }
    const url = { signup: "signup", login: "login", reset: "reset" }[mode];
    const body = mode === "signup" ? { name, email, password } : mode === "login" ? { email, password } : { token: resetToken, password };
    const r = await appFetch<{ user: AppUser }>(`/api/app/auth/${url}`, { body });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onAuthed(r.data.user);
  };

  return (
    <div className="fixed inset-0 z-60 grid place-items-end bg-black/50 backdrop-blur-sm sm:place-items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="auth-title" onClick={(e) => e.stopPropagation()} className="max-h-[94vh] w-full overflow-y-auto rounded-none border border-border bg-card shadow-2xl sm:max-w-md sm:rounded-md">
        <div className="flex items-start justify-between p-5 pb-2">
          <div>
            <h2 id="auth-title" className="font-display text-xl font-bold">{TITLES[mode]}</h2>
            {reason && mode === "signup" && <p className="mt-1.5 text-sm text-muted-foreground">{reason}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-2 hover:bg-secondary"><X size={18} /></button>
        </div>

        {mode === "forgot" && sent ? (
          <div className="space-y-4 p-5 pt-2 text-sm">
            <p className="rounded-sm bg-secondary p-3.5">If an account exists for <strong>{email}</strong>, a reset link is on its way. It stays valid for one hour.</p>
            <button onClick={() => switchTo("login")} className="font-semibold text-primary hover:underline">Back to log in</button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4 p-5 pt-3">
            {(mode === "signup" || mode === "login") && (
              <>
                <button
                  type="button"
                  onClick={startGoogleAuth}
                  disabled={busy || googleBusy}
                  className="flex w-full items-center justify-center gap-2.5 rounded-sm border border-border bg-background px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>{googleBusy ? "Redirecting to Google…" : "Continue with Google"}</span>
                </button>
                <div className="relative flex items-center py-0.5">
                  <div className="flex-1 border-t border-border" />
                  <span className="px-3 text-xs uppercase tracking-wider text-muted-foreground">or</span>
                  <div className="flex-1 border-t border-border" />
                </div>
              </>
            )}
            {mode === "signup" && (
              <label className="block text-sm font-medium">Name <span className="font-normal text-muted-foreground">(optional)</span>
                <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} className={`${field} mt-1.5`} />
              </label>
            )}
            {mode !== "reset" && (
              <label className="block text-sm font-medium">Email
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={`${field} mt-1.5`} />
              </label>
            )}
            {mode !== "forgot" && (
              <label className="block text-sm font-medium">{mode === "reset" ? "New password" : "Password"}
                <div className="relative mt-1.5">
                  <input type={showPassword ? "text" : "password"} required minLength={mode === "login" ? 1 : 8} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} className={`${field} pr-10`} />
                  <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label={showPassword ? "Hide password" : "Show password"}>
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {mode !== "login" && <span className="mt-1 block text-xs font-normal text-muted-foreground">At least 8 characters.</span>}
              </label>
            )}
            {mode === "login" && (
              <button type="button" onClick={() => switchTo("forgot")} className="text-sm font-medium text-primary hover:underline">Forgot password?</button>
            )}

            {error && (
              <div className="space-y-1.5">
                <p role="alert" className="rounded-sm border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">
                  {error}
                </p>
                {mode === "signup" && error.toLowerCase().includes("already exists") && (
                  <button
                    type="button"
                    onClick={() => switchTo("login")}
                    className="text-xs font-semibold text-primary hover:underline block"
                  >
                    Click here to switch to Log in →
                  </button>
                )}
              </div>
            )}

            <button type="submit" disabled={busy} className="w-full rounded-sm bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60">
              {busy ? "Please wait…" : { signup: "Create account", login: "Log in", forgot: "Send reset link", reset: "Save new password" }[mode]}
            </button>

            {(mode === "signup" || mode === "login") && (
              <p className="text-center text-xs leading-relaxed text-muted-foreground">
                {mode === "signup" ? "By creating an account" : "By logging in"}, you agree to our{" "}
                <a href="/terms" target="_blank" rel="noopener noreferrer" className="font-medium text-foreground underline underline-offset-2 hover:text-primary">Terms of use</a>
                {" "}and{" "}
                <a href="/privacy" target="_blank" rel="noopener noreferrer" className="font-medium text-foreground underline underline-offset-2 hover:text-primary">Privacy policy</a>.
              </p>
            )}

            <p className="text-center text-sm text-muted-foreground">
              {mode === "signup" && <>Already have an account? <button type="button" onClick={() => switchTo("login")} className="font-semibold text-primary hover:underline">Log in</button></>}
              {mode === "login" && <>New here? <button type="button" onClick={() => switchTo("signup")} className="font-semibold text-primary hover:underline">Create an account</button></>}
              {mode === "forgot" && <button type="button" onClick={() => switchTo("login")} className="font-semibold text-primary hover:underline">Back to log in</button>}
            </p>
          </form>
        )}
      </div>
    </div>
  );
}