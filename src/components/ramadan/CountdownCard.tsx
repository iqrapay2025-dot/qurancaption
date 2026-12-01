"use client";

import React, { useEffect, useState } from "react";
import { CalendarPlus, Moon } from "lucide-react";
import type { RamadanState } from "@/lib/ramadan/dates";

function formatDateHeading(d: Date): string {
  try {
    return d.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

function buildRamadanIcs(startDate: Date, hijriYear: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const y = startDate.getFullYear();
  const m = pad(startDate.getMonth() + 1);
  const d = pad(startDate.getDate());
  const nextDay = new Date(startDate);
  nextDay.setDate(startDate.getDate() + 1);
  const ny = nextDay.getFullYear();
  const nm = pad(nextDay.getMonth() + 1);
  const nd = pad(nextDay.getDate());
  const stamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Aayah Studio//Ramadan Countdown//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:ramadan-${hijriYear}@aayahstudio.app`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${y}${m}${d}`,
    `DTEND;VALUE=DATE:${ny}${nm}${nd}`,
    `SUMMARY:Expected Start of Ramadan ${hijriYear} AH`,
    "DESCRIPTION:Expected first day of Ramadan (subject to local moon sighting). Open Aayah Studio at /ramadan for Suhoor\\, Iftar\\, and reading plans.",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

export function CountdownCard({ state }: { state: RamadanState }) {
  const [mounted, setMounted] = useState(false);
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setMounted(true);
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const handleDownloadIcs = () => {
    const ics = buildRamadanIcs(state.expectedStartDate, state.hijriYear);
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ramadan-${state.hijriYear}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (state.phase === "during") {
    const day = state.dayOfRamadan ?? 1;
    const pct = Math.min(100, Math.round((day / 30) * 100));
    return (
      <section className="rounded-xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gold">
              Ramadan {state.hijriYear} AH
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-foreground mt-0.5">
              Day {day} of 30
            </h2>
          </div>
          <div className="text-xs font-mono tabular-nums text-muted-foreground">
            {state.daysUntilEid === 1 ? "Last day of Ramadan" : `${state.daysUntilEid} days to Eid`}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          {state.isLastTenNights && (
            <p className="text-xs font-medium text-primary">
              Last 10 Nights{state.isOddNightOfLastTen ? " · Odd night" : ""} — seek Laylat al-Qadr with extra qiyam and du&apos;a.
            </p>
          )}
        </div>
      </section>
    );
  }

  if (state.phase === "after") {
    return (
      <section className="rounded-xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-gold">
          {state.hijriDate.formatted}
        </p>
        <h2 className="font-display text-xl sm:text-2xl font-bold text-foreground">
          Eid Mubarak — Taqabbal Allahu minna wa minkum
        </h2>
        <p className="text-xs sm:text-sm text-muted-foreground">
          Next Ramadan ({state.hijriYear + 1} AH) begins in approximately {state.daysUntilRamadan} days.
        </p>
      </section>
    );
  }

  // Upcoming ("before") state
  const targetMidnight = new Date(
    state.expectedStartDate.getFullYear(),
    state.expectedStartDate.getMonth(),
    state.expectedStartDate.getDate(),
    0,
    0,
    0,
    0
  );
  const diffMs = now ? Math.max(0, targetMidnight.getTime() - now.getTime()) : state.daysUntilRamadan * 86_400_000;
  const days = Math.floor(diffMs / 86_400_000);
  const hours = Math.floor((diffMs % 86_400_000) / 3_600_000);
  const mins = Math.floor((diffMs % 3_600_000) / 60_000);
  const secs = Math.floor((diffMs % 60_000) / 1000);

  return (
    <section
      aria-labelledby="ramadan-countdown-heading"
      className="rounded-xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gold">
            <Moon size={13} aria-hidden="true" />
            <span>Ramadan {state.hijriYear} AH Countdown</span>
          </div>
          <h2
            id="ramadan-countdown-heading"
            className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-foreground"
          >
            {state.daysUntilRamadan === 1
              ? "Ramadan begins tomorrow"
              : `${state.daysUntilRamadan} days to Ramadan`}
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Expected around <strong className="text-foreground">{formatDateHeading(state.expectedStartDate)}</strong>. Exact start depends on the moon sighting.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadIcs}
          className="inline-flex items-center justify-center gap-1.5 self-start shrink-0 rounded-lg border border-border bg-background hover:bg-muted px-3.5 py-2 text-xs font-semibold text-foreground transition-colors cursor-pointer"
        >
          <CalendarPlus size={14} className="text-primary" aria-hidden="true" />
          <span>Add to calendar</span>
        </button>
      </div>

      <div className="grid grid-cols-4 gap-2 sm:gap-3">
        {[
          { label: "Days", value: mounted ? days : state.daysUntilRamadan },
          { label: "Hours", value: mounted ? hours : 0 },
          { label: "Mins", value: mounted ? mins : 0 },
          { label: "Secs", value: mounted ? secs : 0 },
        ].map((unit) => (
          <div
            key={unit.label}
            className="rounded-lg border border-border bg-background/60 p-3 text-center"
          >
            <div className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-foreground">
              {String(unit.value).padStart(2, "0")}
            </div>
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground mt-0.5">
              {unit.label}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
