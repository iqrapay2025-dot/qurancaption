"use client";

import React, { useState, type FormEvent } from "react";
import { Mail, Check, Loader2 } from "lucide-react";
import { appFetch, useSession, type AppUser } from "@/lib/app/client";
import { useWeeklyScheduleTime } from "../useWeeklyScheduleTime";

export function NewsletterSubscribeCard({
  source,
}: {
  source: "blog-index" | "blog-post";
}) {
  const session = useSession();
  const mondayTime = useWeeklyScheduleTime("monday");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleGuestSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setFeedback(null);

    const res = await appFetch<{ status: string; message: string }>(
      "/api/newsletter/subscribe",
      {
        method: "POST",
        body: { email: email.trim(), website, source },
      }
    );

    setBusy(false);
    if (!res.ok) {
      setFeedback({ type: "error", text: res.error });
    } else {
      setFeedback({ type: "success", text: res.data.message });
      if (res.data.status === "pending") {
        setEmail("");
      }
    }
  };

  const handleUserToggle = async () => {
    if (!session.user || busy) return;
    const next = !session.user.blogNewsletterEnabled;
    setBusy(true);
    setFeedback(null);

    const res = await appFetch<{ user: AppUser }>("/api/app/account", {
      method: "PATCH",
      body: { blogNewsletterEnabled: next },
    });

    setBusy(false);
    if (!res.ok) {
      setFeedback({ type: "error", text: res.error });
    } else {
      await session.refresh();
      setFeedback({
        type: "success",
        text: next
          ? "Subscribed to the weekly Monday Journal newsletter."
          : "Weekly Journal newsletter turned off.",
      });
    }
  };

  return (
    <section
      aria-labelledby={`newsletter-heading-${source}`}
      className="rounded-2xl border border-border bg-card p-5 sm:p-7 shadow-xs space-y-4"
    >
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-5">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <Mail size={13} aria-hidden="true" />
            <span>Weekly Journal &amp; Guides Newsletter</span>
          </div>
          <h2
            id={`newsletter-heading-${source}`}
            className="text-lg sm:text-xl font-bold tracking-tight text-foreground"
          >
            Receive new Quran guides every Monday morning
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed max-w-xl">
            Get newly published articles on Quran routines, Hifz memorization, and daily Adhkar delivered calmly to your inbox.
          </p>
        </div>

        <div className="w-full md:w-auto md:min-w-[320px] shrink-0">
          {session.ready && session.user ? (
            <div className="flex flex-col items-stretch sm:items-end gap-2">
              <div className="flex flex-wrap items-center justify-end gap-2.5">
                {session.user.blogNewsletterEnabled && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    <Check size={12} aria-hidden="true" />
                    <span>Subscribed</span>
                  </span>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleUserToggle}
                  className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors disabled:opacity-60 cursor-pointer ${
                    session.user.blogNewsletterEnabled
                      ? "bg-red-600 hover:bg-red-700"
                      : "bg-emerald-600 hover:bg-emerald-700"
                  }`}
                >
                  {busy ? (
                    <>
                      <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                      <span>Saving…</span>
                    </>
                  ) : session.user.blogNewsletterEnabled ? (
                    <span>Unsubscribe</span>
                  ) : (
                    <>
                      <Mail size={14} aria-hidden="true" />
                      <span>Subscribe</span>
                    </>
                  )}
                </button>
              </div>
              {session.user.emailVerified === false && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  Verify your account email first so Monday digests can be delivered.
                </p>
              )}
            </div>
          ) : (
            <form onSubmit={handleGuestSubmit} className="space-y-2">
              {/* Hidden honeypot */}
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
              <div className="flex flex-col sm:flex-row gap-2">
                <label htmlFor={`newsletter-email-${source}`} className="sr-only">
                  Email address
                </label>
                <input
                  id={`newsletter-email-${source}`}
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="flex-1 min-w-0 rounded-lg border border-border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-primary"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors disabled:opacity-60"
                >
                  {busy ? (
                    <>
                      <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                      <span>Sending…</span>
                    </>
                  ) : (
                    <span>Subscribe Free</span>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-2 border-t border-border/60 text-xs text-muted-foreground">
        <span>Sent every {mondayTime} · One-click unsubscribe anytime.</span>
        {feedback && (
          <p
            role={feedback.type === "error" ? "alert" : "status"}
            className={
              feedback.type === "error"
                ? "font-medium text-red-600 dark:text-red-400"
                : "font-medium text-emerald-700 dark:text-emerald-300"
            }
          >
            {feedback.text}
          </p>
        )}
      </div>
    </section>
  );
}
