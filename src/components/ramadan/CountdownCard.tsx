"use client";

import React, { useEffect, useState } from "react";
import { Bell, CalendarPlus, Download, Moon, Share2 } from "lucide-react";
import type { RamadanState } from "@/lib/ramadan/dates";
import { buildRamadanOgUrl } from "@/lib/ramadan/og-params";
import {
  loadRamadanReminderSettings,
  saveRamadanReminderSettings,
  type RamadanReminderSettings,
} from "@/lib/ramadan/reminders";
import { ShareRamadanModal } from "./ShareRamadanModal";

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
    "BEGIN:VALARM",
    "TRIGGER:-P1D",
    "ACTION:DISPLAY",
    `DESCRIPTION:Ramadan ${hijriYear} AH starts tomorrow evening (subject to moonsighting).`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

export function CountdownCard({
  state,
  onOpenReminders,
  compact = false,
}: {
  state: RamadanState;
  onOpenReminders?: () => void;
  compact?: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  const [now, setNow] = useState<Date | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [remindOpen, setRemindOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [reminderSettings, setReminderSettings] = useState<RamadanReminderSettings | null>(null);

  useEffect(() => {
    setMounted(true);
    setNow(new Date());
    setReminderSettings(loadRamadanReminderSettings());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const handleToggleCountdownReminder = (key: "countdown7d" | "countdown3d" | "countdown1d") => {
    const current = reminderSettings ?? loadRamadanReminderSettings();
    const updated = saveRamadanReminderSettings({ [key]: !current[key] });
    setReminderSettings(updated);
  };

  const handleDownloadPng = async () => {
    if (downloading) return;
    setDownloading(true);
    const ogUrl = buildRamadanOgUrl({
      template: "countdown",
      days: state.daysUntilRamadan,
      theme: "dark",
      size: "square",
    });
    try {
      const res = await fetch(ogUrl);
      if (!res.ok) throw new Error("Failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ramadan-countdown-${state.daysUntilRamadan}-days.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      window.open(ogUrl, "_blank", "noopener,noreferrer");
    } finally {
      setDownloading(false);
    }
  };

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
      className={`rounded-2xl border border-border bg-card shadow-xs space-y-4 ${
        compact ? "p-4 sm:p-5" : "p-5 sm:p-6 space-y-5"
      }`}
    >
      <div className={compact ? "space-y-3" : "flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4"}>
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gold">
            <Moon size={13} aria-hidden="true" />
            <span>Ramadan {state.hijriYear} AH Countdown</span>
          </div>
          <h2
            id="ramadan-countdown-heading"
            className={`font-display font-bold tracking-tight text-foreground ${
              compact ? "text-lg sm:text-xl" : "text-2xl sm:text-3xl"
            }`}
          >
            {state.daysUntilRamadan === 1
              ? "Ramadan begins tomorrow"
              : `${state.daysUntilRamadan} days to Ramadan`}
          </h2>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Expected around <strong className="text-foreground">{formatDateHeading(state.expectedStartDate)}</strong>. Exact start depends on the moon sighting.
          </p>
        </div>

        <div className={compact ? "grid grid-cols-2 gap-2" : "flex flex-wrap items-center gap-2 shrink-0"}>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            aria-label="Share Ramadan countdown card"
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background hover:bg-muted px-3 text-xs font-semibold text-foreground transition-colors cursor-pointer ${
              compact ? "min-h-[38px]" : "min-h-[44px] min-w-[44px]"
            }`}
          >
            <Share2 size={14} className="text-primary" aria-hidden="true" />
            <span>Share</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={downloading}
            aria-label="Download Ramadan countdown image"
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background hover:bg-muted px-3 text-xs font-semibold text-foreground transition-colors disabled:opacity-60 cursor-pointer ${
              compact ? "min-h-[38px]" : "min-h-[44px] min-w-[44px]"
            }`}
          >
            <Download size={14} className="text-primary" aria-hidden="true" />
            <span>{downloading ? "Saving…" : "PNG"}</span>
          </button>

          <button
            type="button"
            onClick={() => setRemindOpen((prev) => !prev)}
            aria-expanded={remindOpen}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background hover:bg-muted px-3 text-xs font-semibold text-foreground transition-colors cursor-pointer ${
              compact ? "min-h-[38px]" : "min-h-[44px]"
            }`}
          >
            <Bell size={14} className="text-primary" aria-hidden="true" />
            <span>Remind me</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadIcs}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background hover:bg-muted px-3 text-xs font-semibold text-foreground transition-colors cursor-pointer ${
              compact ? "min-h-[38px]" : "min-h-[44px]"
            }`}
          >
            <CalendarPlus size={14} className="text-primary" aria-hidden="true" />
            <span>{compact ? "Calendar .ics" : "Add to calendar"}</span>
          </button>
        </div>
      </div>

      {remindOpen && mounted && reminderSettings && (
        <div className="rounded-xl border border-border bg-background/80 p-3.5 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-foreground">
              Remind me before Ramadan (in-app while site is open)
            </span>
            {onOpenReminders && (
              <button
                type="button"
                onClick={onOpenReminders}
                className="text-primary font-semibold hover:underline cursor-pointer"
              >
                All &amp; Daily Email settings →
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {([
              { key: "countdown7d" as const, label: "7 days before" },
              { key: "countdown3d" as const, label: "3 days before" },
              { key: "countdown1d" as const, label: "Night before Ramadan" },
            ]).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => handleToggleCountdownReminder(opt.key)}
                aria-pressed={reminderSettings[opt.key]}
                className={`rounded-lg border px-3 py-1.5 font-semibold transition-colors cursor-pointer ${
                  reminderSettings[opt.key]
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground">
            Calendar and countdown dates may shift by a day depending on local moon sighting.
          </p>
        </div>
      )}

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

      <ShareRamadanModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        initialTemplate="countdown"
        initialDays={state.daysUntilRamadan}
      />
    </section>
  );
}
