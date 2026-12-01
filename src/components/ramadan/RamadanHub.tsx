"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Calendar, Compass, HardDrive, Moon } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SocialLinks } from "@/components/SocialLinks";
import {
  getRamadanState,
  loadRamadanSettings,
  saveRamadanSettings,
  type RamadanOffset,
} from "@/lib/ramadan/dates";
import { CountdownCard } from "./CountdownCard";
import { SuhoorIftarCard } from "./SuhoorIftarCard";

const TODAY_LINKS = [
  {
    title: "Read Quran",
    body: "Follow your daily juz or pick up where you paused.",
    href: "/quran",
    icon: BookOpen,
  },
  {
    title: "Madani Mushaf",
    body: "Clean 604-page Mushaf reading with page progress.",
    href: "/mushaf",
    icon: Compass,
  },
  {
    title: "Adhkar & Du'as",
    body: "Morning, evening, sleep, and daily remembrance.",
    href: "/adhkar",
    icon: Moon,
  },
  {
    title: "Hifz Planner",
    body: "Keep Sabaq, Sabqi, and Manzil revision steady.",
    href: "/planner",
    icon: Calendar,
  },
  {
    title: "Offline Downloads",
    body: "Save Surahs and recitations before heading to the masjid.",
    href: "/offline",
    icon: HardDrive,
  },
];

export function RamadanHub() {
  const [mounted, setMounted] = useState(false);
  const [offset, setOffset] = useState<RamadanOffset>(0);

  useEffect(() => {
    setMounted(true);
    setOffset(loadRamadanSettings().startOffsetDays);
  }, []);

  const state = useMemo(() => getRamadanState(new Date(), offset), [offset]);

  const handleOffsetChange = (nextOffset: RamadanOffset) => {
    const updated = saveRamadanSettings({ startOffsetDays: nextOffset });
    setOffset(updated.startOffsetDays);
  };

  const headline =
    state.phase === "during"
      ? `Ramadan Day ${state.dayOfRamadan} of 30`
      : state.phase === "after"
        ? "Eid Mubarak"
        : state.daysUntilRamadan === 1
          ? "Ramadan begins tomorrow"
          : `Ramadan begins in ${state.daysUntilRamadan} days`;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader />

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        {/* Page Header + Moon-sighting Offset Control */}
        <header className="rounded-xl border border-border bg-card p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-0.5 font-medium text-foreground">
                <Moon size={12} className="text-gold" aria-hidden="true" />
                <span>{mounted ? state.hijriDate.formatted : "Hijri Calendar"}</span>
              </span>
              {state.phase === "during" && state.isLastTenNights && (
                <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold text-primary">
                  Last 10 Nights{state.isOddNightOfLastTen ? " · Odd Night" : ""}
                </span>
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              {headline}
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Suhoor &amp; Iftar countdowns, daily Quran links, and moon-sighting calendar adjustment.
            </p>
          </div>

          <div className="rounded-lg border border-border bg-background/60 p-3 space-y-1.5 shrink-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Moon-sighting adjustment
            </div>
            <div className="flex items-center gap-1.5" role="group" aria-label="Ramadan start offset">
              {([-1, 0, 1] as RamadanOffset[]).map((val) => {
                const label = val === 0 ? "Standard" : val > 0 ? "+1 day" : "-1 day";
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => handleOffsetChange(val)}
                    aria-pressed={offset === val}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      offset === val
                        ? "bg-primary text-primary-foreground"
                        : "border border-border bg-card text-foreground hover:bg-muted"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-muted-foreground max-w-[230px] leading-snug">
              Adjust by -1 or +1 day to match NSCIA or your local moonsighting announcement.
            </p>
          </div>
        </header>

        {/* Countdown Card */}
        <CountdownCard state={state} />

        {/* Suhoor & Iftar Times */}
        <SuhoorIftarCard />

        {/* Today in Ramadan Links */}
        <section aria-labelledby="ramadan-today-links-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2
              id="ramadan-today-links-heading"
              className="font-display text-lg sm:text-xl font-bold tracking-tight text-foreground"
            >
              Today in Ramadan
            </h2>
            <Link
              href="/today"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <span>Open Today Routine</span>
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {TODAY_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group rounded-xl border border-border bg-card p-4 shadow-xs transition-colors hover:border-primary/40 hover:bg-muted/30 flex items-start gap-3"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <item.icon size={17} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-sm font-bold text-foreground group-hover:text-primary transition-colors">
                    <span>{item.title}</span>
                    <ArrowRight size={13} className="opacity-60" aria-hidden="true" />
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                    {item.body}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border/60 bg-card/40 py-6 px-4 text-center text-xs text-muted-foreground">
        <div className="mx-auto max-w-5xl flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>Aayah Studio · Ramadan</span>
          <SocialLinks variant="default" />
        </div>
      </footer>
    </div>
  );
}
