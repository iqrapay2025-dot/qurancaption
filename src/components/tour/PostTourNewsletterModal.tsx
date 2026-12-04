"use client";

import React, { useEffect, useState, type FormEvent } from "react";
import { Check, Loader2, Mail, Sun, X } from "lucide-react";
import { appFetch, useSession } from "@/lib/app/client";
import { useWeeklyScheduleTime } from "../useWeeklyScheduleTime";

export const TOUR_NEWSLETTER_PROMPT_KEY = "qcs-tour-newsletter-prompt-done";

function markNewsletterPromptDone() {
  try {
    window.localStorage.setItem(TOUR_NEWSLETTER_PROMPT_KEY, "1");
  } catch {}
}

export function PostTourNewsletterModal({
  open,
  onClose,
  source = "tour-modal",
}: {
  open: boolean;
  onClose: () => void;
  source?: "tour-modal" | "blog-index";
}) {
  const session = useSession();
  const mondayTime = useWeeklyScheduleTime("monday");
  const fridayTime = useWeeklyScheduleTime("friday");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [blogNewsletter, setBlogNewsletter] = useState(true);
  const [fridayReminder, setFridayReminder] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [successHeading, setSuccessHeading] = useState("Check your inbox!");

  const hasActiveSubscription = Boolean(
    session.user &&
      (session.user.blogNewsletterEnabled || session.user.fridayReminderEnabled)
  );

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSuccessMessage(null);
    setSuccessHeading("Check your inbox!");
    const hasExisting = Boolean(
      session.user &&
        (session.user.blogNewsletterEnabled || session.user.fridayReminderEnabled)
    );
    if (hasExisting) {
      setBlogNewsletter(Boolean(session.user!.blogNewsletterEnabled));
      setFridayReminder(Boolean(session.user!.fridayReminderEnabled));
    } else {
      setBlogNewsletter(true);
      setFridayReminder(true);
    }
    if (session.user?.email) {
      setEmail((prev) => (prev.trim() ? prev : session.user!.email));
    }
  }, [open, session.user]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (source === "tour-modal") markNewsletterPromptDone();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, source]);

  if (!open) return null;

  const dismiss = () => {
    if (source === "tour-modal") markNewsletterPromptDone();
    onClose();
  };

  const unsubscribeAll = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);

    const res = await appFetch<{ user: unknown }>("/api/app/account", {
      method: "PATCH",
      body: { blogNewsletterEnabled: false, fridayReminderEnabled: false },
    });

    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }

    if (session.user) {
      await session.refresh();
    }
    setSuccessHeading("Unsubscribed");
    setSuccessMessage("You've been unsubscribed from all weekly emails.");
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!blogNewsletter && !fridayReminder) {
      if (hasActiveSubscription) {
        await unsubscribeAll();
        return;
      }
      setError("Please select at least one option to subscribe.");
      return;
    }

    setBusy(true);
    setError(null);

    const res = await appFetch<{ status: string; message: string }>(
      "/api/newsletter/subscribe",
      {
        method: "POST",
        body: {
          email: email.trim(),
          blogNewsletter,
          fridayReminder,
          source,
          website,
        },
      }
    );

    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }

    markNewsletterPromptDone();
    if (session.user) {
      void session.refresh();
    }
    setSuccessHeading("Check your inbox!");
    setSuccessMessage(res.data.message || "Check your inbox!");
  };

  return (
    <div
      className="fixed inset-0 z-70 grid place-items-end sm:place-items-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
      onClick={dismiss}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="post-tour-newsletter-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-xl border border-border bg-card text-foreground shadow-2xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
              <Mail size={18} aria-hidden="true" />
            </div>
            <div>
              <h2
                id="post-tour-newsletter-title"
                className="font-display text-lg sm:text-xl font-bold leading-tight"
              >
                Stay connected with Aayah Studio
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Calm weekly emails — unsubscribe in one click anytime.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close"
            className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {successMessage ? (
          <div className="space-y-4">
            <div
              role="status"
              className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-start gap-3"
            >
              <Check size={18} className="text-emerald-700 dark:text-emerald-300 shrink-0 mt-0.5" />
              <div className="space-y-1 text-sm">
                <p className="font-semibold text-foreground">{successHeading}</p>
                <p className="text-xs text-muted-foreground leading-relaxed">{successMessage}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={dismiss}
              className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
            >
              Continue
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              aria-hidden="true"
              className="hidden"
            />

            <label className="block text-sm font-medium">
              Email address
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                className="mt-1.5 w-full rounded-lg border border-border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </label>

            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Choose what you&apos;d like to receive
              </p>

              <label className="flex items-start gap-3 rounded-lg border border-border bg-background/60 p-3 cursor-pointer hover:bg-muted/50 transition-colors">
                <input
                  type="checkbox"
                  checked={blogNewsletter}
                  onChange={(e) => setBlogNewsletter(e.target.checked)}
                  className="mt-0.5 size-4 rounded border-border text-emerald-600 focus:ring-primary shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <Mail size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                    <span>Weekly Journal &amp; Guides (Mondays)</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                    Newly published articles on Quran routines, Hifz memorization, and daily reflections every {mondayTime}.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3 rounded-lg border border-border bg-background/60 p-3 cursor-pointer hover:bg-muted/50 transition-colors">
                <input
                  type="checkbox"
                  checked={fridayReminder}
                  onChange={(e) => setFridayReminder(e.target.checked)}
                  className="mt-0.5 size-4 rounded border-border text-emerald-600 focus:ring-primary shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <Sun size={14} className="text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                    <span>Friday Jumu&apos;ah Surah Al-Kahf Reminder</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                    A gentle reminder every {fridayTime} with quick links to Surah Al-Kahf and an Ayah of the Day.
                  </p>
                </div>
              </label>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs sm:text-sm text-red-700 dark:text-red-300"
              >
                {error}
              </p>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={dismiss}
                className="w-full sm:w-auto rounded-lg px-4 py-2.5 text-xs sm:text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              >
                {source === "blog-index" ? "Close" : "Maybe later"}
              </button>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                {hasActiveSubscription && (blogNewsletter || fridayReminder) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={unsubscribeAll}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 hover:bg-red-700 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? (
                      <>
                        <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                        <span>Unsubscribing…</span>
                      </>
                    ) : (
                      <span>Unsubscribe</span>
                    )}
                  </button>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors disabled:opacity-60 cursor-pointer ${
                    hasActiveSubscription && !blogNewsletter && !fridayReminder
                      ? "bg-red-600 hover:bg-red-700"
                      : "bg-emerald-600 hover:bg-emerald-700"
                  }`}
                >
                  {busy ? (
                    <>
                      <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                      <span>
                        {hasActiveSubscription && !blogNewsletter && !fridayReminder
                          ? "Unsubscribing…"
                          : hasActiveSubscription
                            ? "Saving…"
                            : "Subscribing…"}
                      </span>
                    </>
                  ) : (
                    <span>
                      {hasActiveSubscription && !blogNewsletter && !fridayReminder
                        ? "Unsubscribe"
                        : hasActiveSubscription
                          ? "Update preferences"
                          : "Subscribe"}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
