"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Eye, EyeOff, HardDrive, Lock, WifiOff } from "lucide-react";
import { appFetch, useSession, type AppUser } from "@/lib/app/client";
import { Logo, ThemeToggle, useTheme } from "@/components/shared";

type GateMode = "login" | "signup" | "forgot";

const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  not_configured: "Google sign-in is not configured on this server yet.",
  cancelled: "Google sign-in was cancelled.",
  expired: "Your Google sign-in session expired. Please try again.",
  unverified_email: "Your Google account needs a verified email address.",
  account_conflict: "This email is already linked to a different Google account.",
  failed: "We couldn't sign you in with Google. Please try again.",
};

const fieldClass =
  "w-full rounded-sm border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";

export function AuthGateScreen({
  backHref = "/",
  onBack,
}: {
  backHref?: string;
  onBack?: () => void;
}) {
  const session = useSession();
  const { dark, toggle } = useTheme();
  const [mode, setMode] = useState<GateMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncOnline = () => setIsOnline(navigator.onLine);
    syncOnline();
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);
    return () => {
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
    };
  }, []);

  // Surface any ?google_error= returned from OAuth callback, then strip it from URL.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const code = sp.get("google_error");
    if (!code) return;
    setError(GOOGLE_ERROR_MESSAGES[code] ?? GOOGLE_ERROR_MESSAGES.failed);
    sp.delete("google_error");
    const nextSearch = sp.toString();
    const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
    window.history.replaceState({}, document.title, cleanUrl);
  }, []);

  const switchTo = (next: GateMode) => {
    setMode(next);
    setError(null);
    setSent(false);
  };

  const startGoogleAuth = () => {
    if (busy || googleBusy) return;
    if (!isOnline) {
      setError("You're offline. Connect once to sign in — after that, you'll stay signed in offline.");
      return;
    }
    setGoogleBusy(true);
    setError(null);
    session.clearInactivityNotice();
    const returnTo =
      typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search}${window.location.hash}`
        : "/";
    window.location.href = `/api/app/auth/google?returnTo=${encodeURIComponent(returnTo)}`;
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      setError("You're offline. Connect once to sign in — after that, you'll stay signed in offline.");
      return;
    }
    setBusy(true);
    setError(null);
    session.clearInactivityNotice();

    if (mode === "forgot") {
      const r = await appFetch("/api/app/auth/forgot", { body: { email } });
      setBusy(false);
      if (r.ok) setSent(true);
      else setError(r.error);
      return;
    }

    const endpoint = mode === "signup" ? "signup" : "login";
    const body = mode === "signup" ? { name, email, password } : { email, password };
    const r = await appFetch<{ user: AppUser }>(`/api/app/auth/${endpoint}`, { body });
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    session.setUser(r.data.user);
    void session.refresh();
  };

  const heading =
    mode === "signup"
      ? "Create your free account"
      : mode === "forgot"
        ? "Reset your password"
        : "Sign in to continue";

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <header className="border-b border-border/60 bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft size={16} />
              <span>Back to home</span>
            </button>
          ) : (
            <Link
              href={backHref}
              className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft size={16} />
              <span>Back to home</span>
            </Link>
          )}
          <div className="flex items-center gap-3">
            <Link href="/" aria-label="Aayah Studio home">
              <Logo compact />
            </Link>
            <ThemeToggle dark={dark} toggle={toggle} />
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10 sm:py-14">
        <div className="w-full max-w-md rounded-md border border-border bg-card p-6 sm:p-8 shadow-xl space-y-5">
          <div className="space-y-2 text-center">
            <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Lock size={20} aria-hidden="true" />
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
              {heading}
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Sign in once to unlock Quran reading, Mushaf, Adhkar, Hifz Planner, Today, Journal, and Studio across the entire site.
            </p>
          </div>

          {!isOnline && (
            <div
              role="status"
              className="rounded-sm border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs sm:text-sm text-amber-800 dark:text-amber-200 space-y-2.5"
            >
              <div className="flex items-start gap-2">
                <WifiOff size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
                <p className="leading-relaxed">
                  You&apos;re currently offline. Connect once to sign in — after signing in, your session stays active and downloaded Quran &amp; Adhkar work offline.
                </p>
              </div>
              <a
                href="/offline"
                className="inline-flex items-center gap-1.5 rounded-sm border border-amber-600/30 bg-background/80 px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
              >
                <HardDrive size={13} aria-hidden="true" />
                <span>Open Offline Downloads</span>
              </a>
            </div>
          )}

          {session.inactivityNotice && (
            <div
              role="status"
              className="rounded-sm border border-amber-500/40 bg-amber-500/10 p-3 text-xs sm:text-sm text-amber-800 dark:text-amber-200"
            >
              {session.inactivityNotice}
            </div>
          )}

          {mode === "forgot" && sent ? (
            <div className="space-y-4 text-sm">
              <p className="rounded-sm bg-secondary p-3.5 text-foreground">
                If an account exists for <strong>{email}</strong>, a reset link is on its way. It stays valid for one hour.
              </p>
              <button
                type="button"
                onClick={() => switchTo("login")}
                className="font-semibold text-primary hover:underline"
              >
                Back to log in
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              {mode !== "forgot" && (
                <>
                  <button
                    type="button"
                    onClick={startGoogleAuth}
                    disabled={!isOnline || busy || googleBusy}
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
                <label className="block text-sm font-medium">
                  Name <span className="font-normal text-muted-foreground">(optional)</span>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    maxLength={80}
                    className={`${fieldClass} mt-1.5`}
                  />
                </label>
              )}

              <label className="block text-sm font-medium">
                Email
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  className={`${fieldClass} mt-1.5`}
                />
              </label>

              {mode !== "forgot" && (
                <label className="block text-sm font-medium">
                  Password
                  <div className="relative mt-1.5">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={mode === "login" ? 1 : 8}
                      maxLength={128}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete={mode === "login" ? "current-password" : "new-password"}
                      className={`${fieldClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {mode === "signup" && (
                    <span className="mt-1 block text-xs font-normal text-muted-foreground">
                      At least 8 characters.
                    </span>
                  )}
                </label>
              )}

              {mode === "login" && (
                <button
                  type="button"
                  onClick={() => switchTo("forgot")}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  Forgot password?
                </button>
              )}

              {error && (
                <div className="space-y-1.5">
                  <p
                    role="alert"
                    className="rounded-sm border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300"
                  >
                    {error}
                  </p>
                  {mode === "signup" && error.toLowerCase().includes("already exists") && (
                    <button
                      type="button"
                      onClick={() => switchTo("login")}
                      className="block text-xs font-semibold text-primary hover:underline"
                    >
                      Click here to switch to Log in →
                    </button>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={!isOnline || busy || googleBusy}
                className="w-full rounded-sm bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60"
              >
                {busy
                  ? "Please wait…"
                  : mode === "signup"
                    ? "Create account"
                    : mode === "forgot"
                      ? "Send reset link"
                      : "Log in"}
              </button>

              {mode !== "forgot" && (
                <p className="text-center text-xs leading-relaxed text-muted-foreground">
                  {mode === "signup" ? "By creating an account" : "By logging in"}, you agree to our{" "}
                  <Link
                    href="/terms"
                    className="font-medium text-foreground underline underline-offset-2 hover:text-primary"
                  >
                    Terms of use
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/privacy"
                    className="font-medium text-foreground underline underline-offset-2 hover:text-primary"
                  >
                    Privacy policy
                  </Link>
                  .
                </p>
              )}

              <p className="text-center text-sm text-muted-foreground">
                {mode === "signup" && (
                  <>
                    Already have an account?{" "}
                    <button
                      type="button"
                      onClick={() => switchTo("login")}
                      className="font-semibold text-primary hover:underline"
                    >
                      Log in
                    </button>
                  </>
                )}
                {mode === "login" && (
                  <>
                    New here?{" "}
                    <button
                      type="button"
                      onClick={() => switchTo("signup")}
                      className="font-semibold text-primary hover:underline"
                    >
                      Create an account
                    </button>
                  </>
                )}
                {mode === "forgot" && (
                  <button
                    type="button"
                    onClick={() => switchTo("login")}
                    className="font-semibold text-primary hover:underline"
                  >
                    Back to log in
                  </button>
                )}
              </p>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
