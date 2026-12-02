"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  CalendarCheck,
  Check,
  Download,
  Flame,
  HeartHandshake,
  Minus,
  Moon,
  Plus,
  Sun,
  Trash2,
} from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SocialLinks } from "@/components/SocialLinks";
import { EditorialEyebrow } from "@/components/ui/EditorialPrimitives";
import { REDESIGN_PHOTOS } from "@/components/illustrations/RedesignMedia";
import {
  ActivityHeatmapCard,
  KpiQuadCard,
  type HeatmapCell,
  type KpiQuadItem,
} from "@/components/dashboard/AnalyticsPrimitives";
import { getRamadanState, loadRamadanSettings, type RamadanState } from "@/lib/ramadan/dates";
import {
  adjustQada,
  computeTrackerStats,
  createEmptyDayLog,
  deleteAllRamadanData,
  exportTrackerJson,
  getGregorianDateKeyForRamadanDay,
  getPrefilledKhatamPages,
  isAdhkarDoneOnDate,
  loadTrackerStore,
  toggleLastTenNightTask,
  upsertDayLog,
  type FastingStatus,
  type RamadanDayLog,
  type RamadanTrackerStore,
} from "@/lib/ramadan/tracker";

const EMPTY_STORE: RamadanTrackerStore = {
  version: 1,
  days: {},
  lastTenNights: {},
  qadaAdjustment: 0,
  updatedAt: "",
};

const ALL_DAYS = Array.from({ length: 30 }, (_, i) => i + 1);

export function RamadanTracker() {
  const [mounted, setMounted] = useState(false);
  const [store, setStore] = useState<RamadanTrackerStore>(EMPTY_STORE);
  const [ramadanState, setRamadanState] = useState<RamadanState>(() => getRamadanState());
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    const loaded = loadTrackerStore();
    const settings = loadRamadanSettings();
    const rState = getRamadanState(new Date(), settings.startOffsetDays);

    setStore(loaded);
    setRamadanState(rState);
    setSelectedDay(rState.phase === "during" && rState.dayOfRamadan ? rState.dayOfRamadan : 1);
    setMounted(true);
  }, []);

  const currentRamadanDay = ramadanState.phase === "during" ? ramadanState.dayOfRamadan : null;

  const stats = useMemo(
    () => computeTrackerStats(store, currentRamadanDay),
    [store, currentRamadanDay],
  );

  const selectedDateKey = useMemo(
    () => getGregorianDateKeyForRamadanDay(ramadanState.expectedStartDate, selectedDay),
    [ramadanState.expectedStartDate, selectedDay],
  );

  const prefilledKhatamPages = useMemo(
    () => (mounted ? getPrefilledKhatamPages(selectedDay) : 0),
    [mounted, selectedDay],
  );

  const adhkarCompletedFromSection = useMemo(
    () => (mounted ? isAdhkarDoneOnDate(selectedDateKey) : false),
    [mounted, selectedDateKey],
  );

  const activeLog: RamadanDayLog = useMemo(() => {
    const existing = store.days[String(selectedDay)];
    if (existing) {
      return {
        ...existing,
        dateKey: existing.dateKey || selectedDateKey,
        adhkarDone: existing.adhkarDone || adhkarCompletedFromSection,
      };
    }
    return {
      ...createEmptyDayLog(selectedDay, selectedDateKey),
      pagesRead: prefilledKhatamPages,
      adhkarDone: adhkarCompletedFromSection,
    };
  }, [store.days, selectedDay, selectedDateKey, prefilledKhatamPages, adhkarCompletedFromSection]);

  const handlePatchDay = (patch: Partial<Omit<RamadanDayLog, "day" | "updatedAt">>) => {
    const basePayload = store.days[String(selectedDay)]
      ? { dateKey: selectedDateKey, ...patch }
      : {
          dateKey: selectedDateKey,
          pagesRead: prefilledKhatamPages,
          adhkarDone: adhkarCompletedFromSection,
          ...patch,
        };
    const next = upsertDayLog(selectedDay, basePayload, store);
    setStore(next);
    setFeedback(null);
  };

  const handleAdjustQada = (delta: number) => {
    const next = adjustQada(delta, store);
    setStore(next);
  };

  const handleExport = () => {
    const json = exportTrackerJson(store);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "aayah-ramadan-tracker.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setFeedback("Exported your Ramadan tracker backup.");
  };

  const handleDeleteAll = () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    const cleared = deleteAllRamadanData();
    setStore(cleared);
    setConfirmDelete(false);
    setFeedback("All Ramadan data on this device has been deleted.");
  };

  const selectedNightLog = store.lastTenNights[String(selectedDay)];

  const trackerKpiItems: KpiQuadItem[] = useMemo(
    () => [
      {
        label: "Fasts Completed",
        value: mounted ? stats.fastsCompleted : 0,
        subValue: "/ 30",
        delta: mounted
          ? stats.excusedDays > 0
            ? `${stats.excusedDays} excused`
            : "Private device log"
          : "Loading…",
        tone: stats.fastsCompleted > 0 ? "positive" : "neutral",
        icon: Moon,
      },
      {
        label: "Current Streak",
        value: mounted ? `${stats.currentStreak}d` : "0d",
        delta: mounted ? `Best: ${stats.bestStreak} days` : "Best: 0d",
        tone: stats.currentStreak > 0 ? "positive" : "neutral",
        icon: Flame,
      },
      {
        label: "Quran Pages",
        value: mounted ? stats.totalPagesRead.toLocaleString() : 0,
        subValue: "pages",
        delta: mounted
          ? `${Math.min(100, Math.round((stats.totalPagesRead / 604) * 100))}% of Mushaf`
          : "0% of Mushaf",
        tone: stats.totalPagesRead > 0 ? "positive" : "neutral",
        icon: BookOpen,
      },
      {
        label: "Qada Owed",
        value: mounted ? stats.qadaOwed : 0,
        delta: stats.qadaOwed === 0 ? "All caught up" : "Track make-up fasts",
        tone: stats.qadaOwed > 0 ? "attention" : "positive",
        icon: CalendarCheck,
      },
    ],
    [mounted, stats],
  );

  const trackerHeatmapCells: HeatmapCell[] = useMemo(
    () =>
      ALL_DAYS.map((day) => {
        const entry = store.days[String(day)];
        const habits =
          (entry?.suhoor ? 1 : 0) +
          (entry?.taraweeh ? 1 : 0) +
          (entry?.sadaqah ? 1 : 0) +
          (entry?.adhkarDone ? 1 : 0);
        let score = habits + ((entry?.pagesRead ?? 0) > 0 ? 1 : 0);
        if (entry?.fasted === "yes") score += 2;
        else if (entry?.fasted === "excused") score += 1;

        const level: 0 | 1 | 2 | 3 | 4 =
          score === 0 ? 0 : score === 1 ? 1 : score <= 3 ? 2 : score <= 5 ? 3 : 4;
        const fastLabel =
          entry?.fasted === "yes"
            ? "Fasted"
            : entry?.fasted === "excused"
              ? "Excused"
              : entry?.fasted === "no"
                ? "Missed"
                : "Not logged";
        return {
          id: day,
          label: String(day),
          level,
          detail: `Day ${day} · ${fastLabel} · ${entry?.pagesRead ?? 0}p · ${habits}/4 habits`,
          isToday: currentRamadanDay === day,
          isSpecial: day >= 21 && day % 2 === 1,
        };
      }),
    [store.days, currentRamadanDay],
  );

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <SiteHeader />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Top bar */}
        <header className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              href="/ramadan"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft size={14} aria-hidden="true" />
              Back to Ramadan Hub
            </Link>

            {mounted && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExport}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  <Download size={13} aria-hidden="true" />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  onClick={handleDeleteAll}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    confirmDelete
                      ? "border-destructive/60 bg-destructive/10 text-destructive"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Trash2 size={13} aria-hidden="true" />
                  <span>{confirmDelete ? "Confirm delete all Ramadan data" : "Delete my Ramadan data"}</span>
                </button>
              </div>
            )}
          </div>

          <div className="editorial-arrive relative overflow-hidden rounded-2xl border border-[#263662] bg-[#0c1329] p-5 sm:p-6 text-white shadow-lg">
            <img
              src={REDESIGN_PHOTOS.mosqueNight}
              alt="Peaceful illuminated mosque arches at night"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0c1329]/95 via-[#0c1329]/85 to-[#0c1329]/55" />
            <div className="relative z-10 space-y-1.5">
              <EditorialEyebrow darkSurface>
                RAMADAN {ramadanState.hijriYear} AH · DAILY TRACKER
              </EditorialEyebrow>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                Fasting, Worship &amp; Journal
              </h1>
              <p className="text-sm text-[#9aa6c4]">
                Track fasting, suhoor, taraweeh, Quran pages, sadaqah, and private reflections. Saved
                privately on this device.
              </p>
            </div>
          </div>
        </header>

        {feedback && (
          <div
            role="status"
            className="rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-3"
          >
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Analytics Summary + 30-Day Interactive Heatmap */}
        <section
          aria-label="Ramadan summary analytics"
          className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
        >
          <div className="lg:col-span-5 flex flex-col gap-3">
            <KpiQuadCard title="Worship Summary" items={trackerKpiItems} className="flex-1" />

            <div className="rounded-2xl border border-border bg-card px-4 py-3 shadow-xs flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-foreground">Qada Counter Adjustment</div>
                <div className="text-[11px] text-muted-foreground">
                  {mounted ? `${stats.qadaOwed} fast(s) owed across missed & excused days` : "Loading…"}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleAdjustQada(-1)}
                  disabled={!mounted || stats.qadaOwed <= 0}
                  aria-label="Decrease qada days owed"
                  className="grid size-8 place-items-center rounded-lg border border-border bg-background hover:bg-muted disabled:opacity-40 cursor-pointer"
                >
                  <Minus size={13} aria-hidden="true" />
                </button>
                <span className="font-mono text-sm font-bold tabular-nums w-7 text-center">
                  {mounted ? stats.qadaOwed : 0}
                </span>
                <button
                  type="button"
                  onClick={() => handleAdjustQada(1)}
                  disabled={!mounted}
                  aria-label="Increase qada days owed"
                  className="grid size-8 place-items-center rounded-lg border border-border bg-background hover:bg-muted cursor-pointer"
                >
                  <Plus size={13} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <ActivityHeatmapCard
            title="30 Days of Ramadan"
            subtitle="Tap any day below to edit fasting, worship habits, Quran pages, and private journal."
            cells={trackerHeatmapCells}
            columns={10}
            selectedId={selectedDay}
            onSelectCell={(id) => setSelectedDay(Number(id))}
            className="lg:col-span-7"
          />
        </section>

        {/* 30-Day Quick Status Selector */}
        <section aria-labelledby="tracker-grid-heading" className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="tracker-grid-heading" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Quick Fasting Status Grid (Tap a day to edit)
            </h2>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-full bg-primary" /> Fasted
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-full bg-sky-500" /> Excused
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-full bg-amber-500" /> Missed
              </span>
            </div>
          </div>

          <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-10 gap-2">
            {ALL_DAYS.map((day) => {
              const entry = store.days[String(day)];
              const isSelected = day === selectedDay;
              const isToday = currentRamadanDay === day;
              const statusDot =
                entry?.fasted === "yes"
                  ? "bg-primary"
                  : entry?.fasted === "excused"
                    ? "bg-sky-500"
                    : entry?.fasted === "no"
                      ? "bg-amber-500"
                      : "bg-muted-foreground/25";

              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`rounded-xl border p-2.5 min-h-[54px] flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    isSelected
                      ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                      : "border-border bg-background/60 hover:border-primary/40"
                  }`}
                >
                  <span className="font-mono text-xs font-bold tabular-nums text-foreground">
                    {day}
                    {isToday ? "·" : ""}
                  </span>
                  <span className={`size-2 rounded-full ${statusDot}`} />
                </button>
              );
            })}
          </div>
        </section>

        {/* Selected Day Checklist Editor */}
        <section aria-labelledby="tracker-day-heading" className="rounded-xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 id="tracker-day-heading" className="font-display text-lg sm:text-xl font-bold text-foreground">
                  Ramadan Day {selectedDay}
                </h2>
                {currentRamadanDay === selectedDay && (
                  <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                    Today
                  </span>
                )}
                {selectedDay >= 21 && (
                  <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-foreground">
                    Last 10 Nights
                  </span>
                )}
              </div>
              <p className="text-xs font-mono text-muted-foreground mt-0.5">{selectedDateKey}</p>
            </div>
          </div>

          {/* Fasting Status (Yes / Excused / No) */}
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
              Fasting Status
            </label>
            <div className="grid grid-cols-3 gap-2">
              {([
                { val: "yes" as const, label: "Fasted" },
                { val: "excused" as const, label: "Excused" },
                { val: "no" as const, label: "Missed" },
              ]).map((opt) => {
                const selected = activeLog.fasted === opt.val;
                return (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() =>
                      handlePatchDay({
                        fasted: selected ? (null as FastingStatus) : opt.val,
                      })
                    }
                    className={`rounded-xl border px-3 py-3 min-h-[48px] text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                      selected
                        ? opt.val === "yes"
                          ? "border-primary bg-primary/10 text-primary"
                          : opt.val === "excused"
                            ? "border-sky-500/50 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                            : "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                        : "border-border bg-background/60 text-foreground hover:border-primary/40"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Excused days (illness, travel, menstruation) keep your fasting streak intact and add gently to your Qada counter when due to make up.
            </p>
          </div>

          {/* Daily Worship Checkboxes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handlePatchDay({ suhoor: !activeLog.suhoor })}
              className={`rounded-xl border p-3.5 min-h-[52px] flex items-center justify-between text-left transition-colors cursor-pointer ${
                activeLog.suhoor
                  ? "border-primary/40 bg-primary/10"
                  : "border-border bg-background/60 hover:border-primary/40"
              }`}
            >
              <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-foreground">
                <Sun size={15} className="text-primary" aria-hidden="true" />
                Suhoor (pre-dawn meal)
              </span>
              <span
                className={`flex size-5 items-center justify-center rounded border ${
                  activeLog.suhoor
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-transparent"
                }`}
              >
                <Check size={12} aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => handlePatchDay({ taraweeh: !activeLog.taraweeh })}
              className={`rounded-xl border p-3.5 min-h-[52px] flex items-center justify-between text-left transition-colors cursor-pointer ${
                activeLog.taraweeh
                  ? "border-primary/40 bg-primary/10"
                  : "border-border bg-background/60 hover:border-primary/40"
              }`}
            >
              <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-foreground">
                <Moon size={15} className="text-primary" aria-hidden="true" />
                Taraweeh / Qiyam
              </span>
              <span
                className={`flex size-5 items-center justify-center rounded border ${
                  activeLog.taraweeh
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-transparent"
                }`}
              >
                <Check size={12} aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => handlePatchDay({ sadaqah: !activeLog.sadaqah })}
              className={`rounded-xl border p-3.5 min-h-[52px] flex items-center justify-between text-left transition-colors cursor-pointer ${
                activeLog.sadaqah
                  ? "border-primary/40 bg-primary/10"
                  : "border-border bg-background/60 hover:border-primary/40"
              }`}
            >
              <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-foreground">
                <HeartHandshake size={15} className="text-primary" aria-hidden="true" />
                Sadaqah / Charity
              </span>
              <span
                className={`flex size-5 items-center justify-center rounded border ${
                  activeLog.sadaqah
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-transparent"
                }`}
              >
                <Check size={12} aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => handlePatchDay({ adhkarDone: !activeLog.adhkarDone })}
              className={`rounded-xl border p-3.5 min-h-[52px] flex items-center justify-between text-left transition-colors cursor-pointer ${
                activeLog.adhkarDone
                  ? "border-primary/40 bg-primary/10"
                  : "border-border bg-background/60 hover:border-primary/40"
              }`}
            >
              <div>
                <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-foreground">
                  <Moon size={15} className="text-primary" aria-hidden="true" />
                  Adhkar &amp; Du&apos;a
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  {adhkarCompletedFromSection ? "Synced from Adhkar progress" : "Tap to mark done"}
                </div>
              </div>
              <span
                className={`flex size-5 items-center justify-center rounded border ${
                  activeLog.adhkarDone
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-transparent"
                }`}
              >
                <Check size={12} aria-hidden="true" />
              </span>
            </button>
          </div>

          {/* Last 10 Nights extra checklist when viewing Days 21-30 */}
          {selectedDay >= 21 && (
            <div className="rounded-xl border border-primary/25 bg-primary/5 p-4 space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-primary">
                Night {selectedDay} Devotions {selectedDay % 2 === 1 ? "· Odd Night" : ""}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {([
                  { key: "qiyamExtra" as const, label: "Extra Qiyam / Tahajjud" },
                  { key: "extraDhikr" as const, label: "Extra Dhikr & Istighfar" },
                  { key: "laylatDua" as const, label: "Laylat al-Qadr Du'a" },
                ]).map((task) => {
                  const checked = Boolean(selectedNightLog?.[task.key]);
                  return (
                    <button
                      key={task.key}
                      type="button"
                      onClick={() => setStore(toggleLastTenNightTask(selectedDay, task.key, store))}
                      className={`rounded-lg border px-3 py-2.5 min-h-[44px] flex items-center justify-between gap-2 text-xs font-semibold transition-colors cursor-pointer ${
                        checked
                          ? "border-primary bg-primary/15 text-foreground"
                          : "border-border bg-card text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <span>{task.label}</span>
                      <span
                        className={`flex size-4 shrink-0 items-center justify-center rounded border ${
                          checked
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-transparent"
                        }`}
                      >
                        <Check size={11} aria-hidden="true" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quran Pages & Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tracker-pages-read" className="text-xs font-medium text-muted-foreground flex items-center justify-between mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen size={13} className="text-primary" aria-hidden="true" />
                  Quran Pages Read
                </span>
                {prefilledKhatamPages > 0 && (
                  <span className="text-[11px] font-mono text-primary">
                    Khatam goal: {prefilledKhatamPages}p
                  </span>
                )}
              </label>
              <input
                id="tracker-pages-read"
                type="number"
                min={0}
                max={604}
                value={activeLog.pagesRead}
                onChange={(e) =>
                  handlePatchDay({ pagesRead: Math.max(0, Math.min(604, Number(e.target.value) || 0)) })
                }
                className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm font-mono tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            <div>
              <label htmlFor="tracker-sadaqah-note" className="text-xs font-medium text-muted-foreground block mb-1.5">
                Sadaqah Note (optional)
              </label>
              <input
                id="tracker-sadaqah-note"
                type="text"
                maxLength={200}
                placeholder="e.g., Iftar meal, family gift, charity"
                value={activeLog.sadaqahNote ?? ""}
                onChange={(e) => handlePatchDay({ sadaqahNote: e.target.value })}
                className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
          </div>

          <div>
            <label htmlFor="tracker-journal-line" className="text-xs font-medium text-muted-foreground block mb-1.5">
              Private Reflection Line (saved on this device only)
            </label>
            <input
              id="tracker-journal-line"
              type="text"
              maxLength={400}
              placeholder="A brief du'a, gratitude note, or ayah that moved your heart today..."
              value={activeLog.journal ?? ""}
              onChange={(e) => handlePatchDay({ journal: e.target.value })}
              className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
        </section>
      </main>

      <footer className="border-t border-border/60 py-6 mt-auto">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>Aayah Studio · Ramadan Tracker</span>
          <SocialLinks variant="default" />
        </div>
      </footer>
    </div>
  );
}
