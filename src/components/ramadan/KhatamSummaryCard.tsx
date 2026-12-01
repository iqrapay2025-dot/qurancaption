"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, CheckCircle2 } from "lucide-react";
import {
  buildKhatamSchedule,
  computeKhatamStats,
  loadKhatamStore,
  type KhatamStore,
} from "@/lib/ramadan/khatam";

export function KhatamSummaryCard({ dayOfRamadan }: { dayOfRamadan: number | null }) {
  const [mounted, setMounted] = useState(false);
  const [store, setStore] = useState<KhatamStore | null>(null);

  useEffect(() => {
    setStore(loadKhatamStore());
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <section className="rounded-xl border border-border bg-card p-5 shadow-xs animate-pulse">
        <div className="h-4 w-32 rounded bg-muted" />
        <div className="h-5 w-56 rounded bg-muted mt-2" />
      </section>
    );
  }

  const plan = store?.plan ?? null;

  if (!plan || !store) {
    return (
      <section
        aria-labelledby="ramadan-khatam-summary-heading"
        className="rounded-xl border border-border bg-card p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-gold">
            Khatam Planner
          </p>
          <h2 id="ramadan-khatam-summary-heading" className="font-display text-lg font-bold text-foreground">
            Plan Your Quran Completion
          </h2>
          <p className="text-xs text-muted-foreground">
            Schedule 1, 2, or 3 Khatams by day or around the 5 daily prayers.
          </p>
        </div>

        <Link
          href="/ramadan/khatam"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary text-primary-foreground px-4 py-2.5 min-h-[44px] text-xs font-semibold hover:opacity-95 transition-opacity shrink-0"
        >
          Start Khatam Plan
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </section>
    );
  }

  const schedule = buildKhatamSchedule(plan, store);
  const stats = computeKhatamStats(plan, store, dayOfRamadan);
  const todayItem =
    dayOfRamadan !== null ? schedule.find((d) => d.day === dayOfRamadan) : undefined;
  const focus = todayItem ?? schedule.find((d) => !d.completed) ?? schedule[schedule.length - 1];

  return (
    <section
      aria-labelledby="ramadan-khatam-summary-heading"
      className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-3.5"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-gold">
              Khatam Progress
            </span>
            <span className="font-mono text-xs font-semibold tabular-nums text-primary">
              {stats.percentComplete}%
            </span>
          </div>
          <h2 id="ramadan-khatam-summary-heading" className="font-display text-lg font-bold text-foreground">
            {todayItem ? `Day ${todayItem.day} Reading` : focus ? `Next Up: Day ${focus.day}` : "Khatam Complete"}
          </h2>
          {focus && (
            <p className="text-xs text-muted-foreground">
              <span className="font-mono tabular-nums text-foreground font-medium">
                Pages {focus.mushafStartPage}–{focus.mushafEndPage}
              </span>{" "}
              · Juz {focus.juzStart}
              {focus.juzEnd !== focus.juzStart ? `–${focus.juzEnd}` : ""} · {focus.surahLabel}
              {focus.completed && (
                <span className="inline-flex items-center gap-1 text-primary font-medium ml-2">
                  <CheckCircle2 size={12} aria-hidden="true" />
                  Done
                </span>
              )}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {focus && (
            <Link
              href={`/mushaf/${focus.mushafStartPage}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 min-h-[40px] text-xs font-semibold text-foreground hover:border-primary/40 transition-colors"
            >
              <BookOpen size={13} className="text-primary" aria-hidden="true" />
              Mushaf p. {focus.mushafStartPage}
            </Link>
          )}
          <Link
            href="/ramadan/khatam"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-foreground px-3.5 py-2 min-h-[40px] text-xs font-semibold hover:opacity-95 transition-opacity"
          >
            Open Planner
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="space-y-1">
        <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
          <div
            className="h-full bg-primary rounded-full transition-all duration-500"
            style={{ width: `${stats.percentComplete}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-muted-foreground">
          <span>
            {stats.daysCompleted} / {stats.totalDays} days
          </span>
          <span>
            {stats.pagesCompleted.toLocaleString()} / {stats.totalPages.toLocaleString()} pages
          </span>
        </div>
      </div>
    </section>
  );
}
