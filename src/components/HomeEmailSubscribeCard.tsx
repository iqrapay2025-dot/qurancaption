"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Mail } from "lucide-react";
import { useSession, type AppUser } from "@/lib/app/client";
import { PostTourNewsletterModal } from "./tour/PostTourNewsletterModal";

/**
 * Slim 1-line home-page strip that opens the unified Weekly Journal &
 * Friday Surah Al-Kahf modal, keeping returning subscribers' view minimal.
 */
export function HomeEmailSubscribeCard({ user }: { user?: AppUser | null }) {
  const session = useSession();
  const activeUser = user ?? session.user;
  const [modalOpen, setModalOpen] = useState(false);

  const hasBlog = Boolean(activeUser?.blogNewsletterEnabled);
  const hasFriday = Boolean(activeUser?.fridayReminderEnabled);
  const hasActiveSubscription = hasBlog || hasFriday;

  const activeLabel =
    hasBlog && hasFriday
      ? "Weekly Journal & Friday Al-Kahf"
      : hasBlog
        ? "Weekly Journal"
        : "Friday Al-Kahf Reminder";

  return (
    <>
      {hasActiveSubscription ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-card/60 px-3.5 py-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
              <Check size={11} aria-hidden="true" />
              <span>Subscribed</span>
            </span>
            <span className="text-muted-foreground truncate">{activeLabel}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/blog"
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <span>Browse Journal</span>
              <ArrowRight size={12} aria-hidden="true" />
            </Link>
            <span className="text-border" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              Manage
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-4 py-3 sm:px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-emerald-600/15 text-emerald-700 dark:text-emerald-300">
              <Mail size={15} aria-hidden="true" />
            </span>
            <div>
              <span className="font-semibold text-foreground">
                Weekly Journal &amp; Friday Al-Kahf Emails
              </span>
              <span className="text-muted-foreground">
                {" "}
                — Calm Monday guides &amp; Jumu&apos;ah reminders.
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
            <Link
              href="/blog"
              className="inline-flex items-center gap-1 rounded-md border border-border bg-card hover:bg-muted px-3 py-1.5 text-xs font-semibold text-foreground transition-colors"
            >
              <span>Browse Journal</span>
              <ArrowRight size={12} aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              Subscribe
            </button>
          </div>
        </div>
      )}

      <PostTourNewsletterModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        source="blog-index"
      />
    </>
  );
}
