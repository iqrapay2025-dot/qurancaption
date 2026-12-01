"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Flame,
  Headphones,
  RotateCcw,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SocialLinks } from "@/components/SocialLinks";
import { EditorialEyebrow } from "@/components/ui/EditorialPrimitives";
import { REDESIGN_PHOTOS } from "@/components/illustrations/RedesignMedia";
import { getRamadanState, loadRamadanSettings, type RamadanState } from "@/lib/ramadan/dates";
import {
  buildKhatamSchedule,
  computeKhatamStats,
  createKhatamPlan,
  exportKhatamJson,
  importKhatamJson,
  loadKhatamStore,
  resetKhatamStore,
  toggleKhatamChunk,
  toggleKhatamDay,
  type KhatamCount,
  type KhatamDaySchedule,
  type KhatamPrayerKey,
  type KhatamStore,
  type KhatamStyle,
  type KhatamTargetEndDay,
} from "@/lib/ramadan/khatam";
import { TOTAL_MUSHAF_PAGES } from "@/lib/planner/mushaf-grid";

const EMPTY_STORE: KhatamStore = {
  version: 1,
  plan: null,
  completedDays: [],
  completedChunks: {},
  updatedAt: "",
};

function formatMushafRange(start: number, end: number): string {
  if (start === end) return `p. ${start}`;
  return `p. ${start}–${end}`;
}

function formatJuzRange(start: number, end: number): string {
  if (start === end) return `Juz ${start}`;
  return `Juz ${start}–${end}`;
}

export function KhatamPlanner() {
  const [mounted, setMounted] = useState(false);
  const [store, setStore] = useState<KhatamStore>(EMPTY_STORE);
  const [ramadanState, setRamadanState] = useState<RamadanState>(() => getRamadanState());

  // Wizard / setup form state
  const [editingPlan, setEditingPlan] = useState(false);
  const [khatams, setKhatams] = useState<KhatamCount>(1);
  const [style, setStyle] = useState<KhatamStyle>("per-day");
  const [targetEndDay, setTargetEndDay] = useState<KhatamTargetEndDay>(30);
  const [startDay, setStartDay] = useState<number>(1);
  const [startPage, setStartPage] = useState<number>(1);
  const [preserveProgress, setPreserveProgress] = useState<boolean>(true);

  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [confirmReset, setConfirmReset] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const loadedStore = loadKhatamStore();
    const settings = loadRamadanSettings();
    const rState = getRamadanState(new Date(), settings.startOffsetDays);

    setStore(loadedStore);
    setRamadanState(rState);

    if (loadedStore.plan) {
      setKhatams(loadedStore.plan.khatams);
      setStyle(loadedStore.plan.style);
      setTargetEndDay(loadedStore.plan.targetEndDay);
      setStartDay(loadedStore.plan.startDay);
      setStartPage(loadedStore.plan.startPage);

      const sched = buildKhatamSchedule(loadedStore.plan, loadedStore);
      const todayMatch =
        rState.dayOfRamadan !== null
          ? sched.find((d) => d.day === rState.dayOfRamadan)
          : undefined;
      const firstUnread = sched.find((d) => !d.completed);
      setSelectedDay(todayMatch?.day ?? firstUnread?.day ?? sched[0]?.day ?? 1);
    } else if (rState.dayOfRamadan !== null) {
      setStartDay(rState.dayOfRamadan);
      setSelectedDay(rState.dayOfRamadan);
    }

    setMounted(true);
  }, []);

  const plan = store.plan;

  const schedule = useMemo<KhatamDaySchedule[]>(() => {
    if (!plan) return [];
    return buildKhatamSchedule(plan, store);
  }, [plan, store]);

  const currentRamadanDay = ramadanState.phase === "during" ? ramadanState.dayOfRamadan : null;

  const stats = useMemo(() => {
    if (!plan) return null;
    return computeKhatamStats(plan, store, currentRamadanDay);
  }, [plan, store, currentRamadanDay]);

  const activeDay = useMemo(() => {
    if (schedule.length === 0) return null;
    return schedule.find((d) => d.day === selectedDay) ?? schedule[0];
  }, [schedule, selectedDay]);

  const previewStats = useMemo(() => {
    const clampedStart = Math.max(1, Math.min(targetEndDay, startDay));
    const days = Math.max(1, targetEndDay - clampedStart + 1);
    const total = Math.max(1, TOTAL_MUSHAF_PAGES * khatams - startPage + 1);
    const avg = Math.ceil(total / days);
    return { days, total, avg, clampedStart };
  }, [khatams, startDay, startPage, targetEndDay]);

  const handleSavePlan = (e: React.FormEvent) => {
    e.preventDefault();
    const clampedStartDay = Math.max(1, Math.min(targetEndDay, startDay));
    const clampedStartPage = Math.max(1, Math.min(TOTAL_MUSHAF_PAGES, startPage));
    const nextStore = createKhatamPlan(
      {
        khatams,
        style,
        targetEndDay,
        startDay: clampedStartDay,
        startPage: clampedStartPage,
      },
      { preserveProgress: Boolean(plan && preserveProgress) },
    );
    setStore(nextStore);
    setEditingPlan(false);
    setConfirmReset(false);
    setFeedback({ type: "ok", text: "Khatam schedule updated." });

    const nextSchedule = nextStore.plan ? buildKhatamSchedule(nextStore.plan, nextStore) : [];
    const todayMatch =
      currentRamadanDay !== null
        ? nextSchedule.find((d) => d.day === currentRamadanDay)
        : undefined;
    const firstUnread = nextSchedule.find((d) => !d.completed);
    setSelectedDay(todayMatch?.day ?? firstUnread?.day ?? nextSchedule[0]?.day ?? clampedStartDay);
  };

  const handleToggleDay = (day: number) => {
    const next = toggleKhatamDay(day, store);
    setStore(next);
    setFeedback(null);
  };

  const handleToggleChunk = (day: number, prayer: KhatamPrayerKey) => {
    const next = toggleKhatamChunk(day, prayer, store);
    setStore(next);
    setFeedback(null);
  };

  const handleExport = () => {
    const json = exportKhatamJson(store);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aayah-ramadan-khatam.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setFeedback({ type: "ok", text: "Exported your Khatam backup." });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const res = importKhatamJson(text);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setStore(res.store);
      if (res.store.plan) {
        setKhatams(res.store.plan.khatams);
        setStyle(res.store.plan.style);
        setTargetEndDay(res.store.plan.targetEndDay);
        setStartDay(res.store.plan.startDay);
        setStartPage(res.store.plan.startPage);
        setSelectedDay(res.store.plan.startDay);
      }
      setEditingPlan(false);
      setFeedback({ type: "ok", text: "Khatam plan imported." });
    } catch {
      setFeedback({ type: "error", text: "Could not read selected file." });
    }
  };

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    const cleared = resetKhatamStore();
    setStore(cleared);
    setConfirmReset(false);
    setEditingPlan(false);
    setKhatams(1);
    setStyle("per-day");
    setTargetEndDay(30);
    setStartDay(currentRamadanDay ?? 1);
    setStartPage(1);
    setFeedback({ type: "ok", text: "Khatam plan cleared." });
  };

  const showSetupForm = !mounted ? false : !plan || editingPlan;

  const activeIndex = activeDay ? schedule.findIndex((d) => d.day === activeDay.day) : -1;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <SiteHeader />

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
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

            {mounted && plan && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingPlan((prev) => !prev);
                    setConfirmReset(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:border-primary/40 transition-colors cursor-pointer"
                >
                  <SlidersHorizontal size={13} aria-hidden="true" />
                  {editingPlan ? "Close setup" : "Customize plan"}
                </button>

                <button
                  type="button"
                  onClick={handleExport}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  title="Export JSON backup"
                >
                  <Download size={13} aria-hidden="true" />
                  <span className="hidden sm:inline">Export</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  title="Import JSON backup"
                >
                  <Upload size={13} aria-hidden="true" />
                  <span className="hidden sm:inline">Import</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportFile}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={handleReset}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    confirmReset
                      ? "border-destructive/60 bg-destructive/10 text-destructive"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  {confirmReset ? "Confirm reset" : "Reset"}
                </button>
              </div>
            )}
          </div>

          <div className="editorial-arrive relative overflow-hidden rounded-2xl border border-[#263662] bg-[#0c1329] p-5 sm:p-6 text-white shadow-lg">
            <img
              src={REDESIGN_PHOTOS.eveningArchway}
              alt="Carved archway at sunset"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0c1329]/95 via-[#0c1329]/85 to-[#0c1329]/55" />
            <div className="relative z-10 space-y-1.5">
              <EditorialEyebrow darkSurface>
                RAMADAN {ramadanState.hijriYear} AH · KHATAM PLANNER
              </EditorialEyebrow>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                Quran Completion Schedule
              </h1>
              <p className="text-sm text-[#9aa6c4]">
                Divide the {TOTAL_MUSHAF_PAGES}-page Madani Mushaf into steady daily or per-prayer portions.
                Saved privately on this device.
              </p>
            </div>
          </div>
        </header>

        {feedback && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-3 ${
              feedback.type === "error"
                ? "border-destructive/40 bg-destructive/10 text-destructive"
                : "border-primary/30 bg-primary/5 text-foreground"
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Skeleton before hydration */}
        {!mounted && (
          <div className="rounded-xl border border-border bg-card p-6 animate-pulse space-y-3">
            <div className="h-5 w-48 rounded bg-muted" />
            <div className="h-24 w-full rounded-lg bg-muted/60" />
          </div>
        )}

        {/* Plan Setup / Customize Wizard */}
        {mounted && showSetupForm && (
          <section
            aria-labelledby="khatam-setup-heading"
            className="rounded-xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="khatam-setup-heading" className="font-display text-lg font-bold text-foreground">
                  {plan ? "Adjust Your Khatam Plan" : "Build Your Ramadan Khatam Plan"}
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Choose your pace and whether to read once daily or around each prayer.
                </p>
              </div>
              {!plan && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  <Upload size={13} aria-hidden="true" />
                  Restore JSON backup
                </button>
              )}
              {!plan && (
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              )}
            </div>

            <form onSubmit={handleSavePlan} className="space-y-5">
              {/* Goal */}
              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
                  1. Completion Goal
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {([
                    { count: 1 as const, label: "1 Khatam", sub: "604 pages · ~1 Juz/day" },
                    { count: 2 as const, label: "2 Khatams", sub: "1,208 pages · ~2 Juz/day" },
                    { count: 3 as const, label: "3 Khatams", sub: "1,812 pages · ~3 Juz/day" },
                  ]).map((opt) => {
                    const selected = khatams === opt.count;
                    return (
                      <button
                        key={opt.count}
                        type="button"
                        onClick={() => setKhatams(opt.count)}
                        className={`text-left rounded-xl border p-3.5 min-h-[56px] transition-colors cursor-pointer ${
                          selected
                            ? "border-primary bg-primary/10 text-foreground"
                            : "border-border bg-background/60 text-foreground hover:border-primary/40"
                        }`}
                      >
                        <div className="text-sm font-semibold">{opt.label}</div>
                        <div className="text-xs text-muted-foreground mt-0.5 font-mono tabular-nums">
                          {opt.sub}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Rhythm + Target Finish */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
                    2. Daily Rhythm
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setStyle("per-day")}
                      className={`text-left rounded-xl border p-3 min-h-[56px] transition-colors cursor-pointer ${
                        style === "per-day"
                          ? "border-primary bg-primary/10"
                          : "border-border bg-background/60 hover:border-primary/40"
                      }`}
                    >
                      <div className="text-sm font-semibold">Per day</div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">One daily block</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStyle("per-prayer")}
                      className={`text-left rounded-xl border p-3 min-h-[56px] transition-colors cursor-pointer ${
                        style === "per-prayer"
                          ? "border-primary bg-primary/10"
                          : "border-border bg-background/60 hover:border-primary/40"
                      }`}
                    >
                      <div className="text-sm font-semibold">Per prayer</div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">Split across 5 Salah</div>
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
                    3. Target Finish
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setTargetEndDay(30)}
                      className={`text-left rounded-xl border p-3 min-h-[56px] transition-colors cursor-pointer ${
                        targetEndDay === 30
                          ? "border-primary bg-primary/10"
                          : "border-border bg-background/60 hover:border-primary/40"
                      }`}
                    >
                      <div className="text-sm font-semibold">Day 30</div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">Full Ramadan</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTargetEndDay(27);
                        if (startDay > 27) setStartDay(27);
                      }}
                      className={`text-left rounded-xl border p-3 min-h-[56px] transition-colors cursor-pointer ${
                        targetEndDay === 27
                          ? "border-primary bg-primary/10"
                          : "border-border bg-background/60 hover:border-primary/40"
                      }`}
                    >
                      <div className="text-sm font-semibold">Night 27</div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">Finish early</div>
                    </button>
                  </div>
                </div>
              </div>

              {/* Start Day & Start Page */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="khatam-start-day" className="text-xs font-medium text-muted-foreground block mb-1.5">
                    Start on Ramadan Day (1–{targetEndDay})
                  </label>
                  <input
                    id="khatam-start-day"
                    type="number"
                    min={1}
                    max={targetEndDay}
                    value={startDay}
                    onChange={(e) => setStartDay(Math.max(1, Math.min(targetEndDay, Number(e.target.value) || 1)))}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
                <div>
                  <label htmlFor="khatam-start-page" className="text-xs font-medium text-muted-foreground block mb-1.5">
                    Starting Mushaf Page (1–{TOTAL_MUSHAF_PAGES})
                  </label>
                  <input
                    id="khatam-start-page"
                    type="number"
                    min={1}
                    max={TOTAL_MUSHAF_PAGES}
                    value={startPage}
                    onChange={(e) =>
                      setStartPage(Math.max(1, Math.min(TOTAL_MUSHAF_PAGES, Number(e.target.value) || 1)))
                    }
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
              </div>

              {plan && (
                <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={preserveProgress}
                    onChange={(e) => setPreserveProgress(e.target.checked)}
                    className="rounded border-border text-primary focus:ring-primary/30"
                  />
                  Keep already completed days &amp; prayer checkmarks
                </label>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-border/70">
                <p className="text-xs text-muted-foreground font-mono tabular-nums">
                  {previewStats.total.toLocaleString()} pages · Days {previewStats.clampedStart}–{targetEndDay} ({previewStats.days} days) · ~{previewStats.avg} pages/day
                </p>
                <div className="flex items-center gap-2">
                  {plan && (
                    <button
                      type="button"
                      onClick={() => setEditingPlan(false)}
                      className="rounded-lg border border-border px-4 py-2.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    className="rounded-lg bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold hover:opacity-95 transition-opacity cursor-pointer"
                  >
                    {plan ? "Update Schedule" : "Create Khatam Plan"}
                  </button>
                </div>
              </div>
            </form>
          </section>
        )}

        {/* Active Plan Workspace */}
        {mounted && plan && stats && activeDay && (
          <div className="space-y-6">
            {/* Progress & Pace Card */}
            <section className="rounded-xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-gold">
                      {plan.khatams} {plan.khatams === 1 ? "Khatam" : "Khatams"} ·{" "}
                      {plan.style === "per-prayer" ? "5 Prayers / Day" : "Daily Block"} · Target Day{" "}
                      {plan.targetEndDay}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        stats.status === "behind"
                          ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                          : stats.status === "ahead"
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : "bg-primary/10 text-primary"
                      }`}
                    >
                      {stats.status === "behind"
                        ? `${Math.abs(stats.deltaPages)}p behind`
                        : stats.status === "ahead"
                          ? `${stats.deltaPages}p ahead`
                          : "On track"}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-foreground">
                      {stats.percentComplete}%
                    </span>
                    <span className="text-xs text-muted-foreground font-mono tabular-nums">
                      {stats.pagesCompleted.toLocaleString()} / {stats.totalPages.toLocaleString()} pages read
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-4 text-xs">
                  <div className="rounded-lg border border-border/80 bg-background/60 px-3 py-2">
                    <div className="text-[11px] text-muted-foreground">Days Done</div>
                    <div className="font-mono font-bold tabular-nums text-sm text-foreground mt-0.5">
                      {stats.daysCompleted} / {stats.totalDays}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border/80 bg-background/60 px-3 py-2">
                    <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                      <Flame size={12} className="text-gold" aria-hidden="true" />
                      Streak
                    </div>
                    <div className="font-mono font-bold tabular-nums text-sm text-foreground mt-0.5">
                      {stats.streakDays} {stats.streakDays === 1 ? "day" : "days"}
                    </div>
                  </div>
                </div>
              </div>

              <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-500"
                  style={{ width: `${stats.percentComplete}%` }}
                />
              </div>

              {stats.status === "behind" && stats.pagesRemaining > 0 && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-foreground">
                  <AlertCircle size={15} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="leading-relaxed">
                    Catch-up pace: read <strong className="font-mono tabular-nums">{stats.catchUpPagesPerDay} pages/day</strong>{" "}
                    over the remaining {stats.remainingDaysFromToday}{" "}
                    {stats.remainingDaysFromToday === 1 ? "day" : "days"} to finish on Day {plan.targetEndDay}. Your
                    completed history remains intact.
                  </p>
                </div>
              )}
            </section>

            {/* Focused Day Card */}
            <section
              aria-labelledby="khatam-day-heading"
              className="rounded-xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={activeIndex <= 0}
                    onClick={() => activeIndex > 0 && setSelectedDay(schedule[activeIndex - 1].day)}
                    aria-label="Previous day"
                    className="rounded-lg border border-border bg-background p-2 text-muted-foreground hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronLeft size={15} aria-hidden="true" />
                  </button>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 id="khatam-day-heading" className="font-display text-lg sm:text-xl font-bold text-foreground">
                        Ramadan Day {activeDay.day}
                      </h2>
                      {currentRamadanDay === activeDay.day && (
                        <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary">
                          Today
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {formatJuzRange(activeDay.juzStart, activeDay.juzEnd)} · {activeDay.surahLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={activeIndex < 0 || activeIndex >= schedule.length - 1}
                    onClick={() =>
                      activeIndex >= 0 &&
                      activeIndex < schedule.length - 1 &&
                      setSelectedDay(schedule[activeIndex + 1].day)
                    }
                    aria-label="Next day"
                    className="rounded-lg border border-border bg-background p-2 text-muted-foreground hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronRight size={15} aria-hidden="true" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleDay(activeDay.day)}
                  className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 min-h-[44px] text-sm font-semibold transition-colors cursor-pointer ${
                    activeDay.completed
                      ? "border border-primary/40 bg-primary/10 text-primary hover:bg-primary/15"
                      : "bg-primary text-primary-foreground hover:opacity-95"
                  }`}
                >
                  <Check size={16} aria-hidden="true" />
                  {activeDay.completed ? "Completed" : `Mark Day ${activeDay.day} Done`}
                </button>
              </div>

              {/* Page Target & Quick Reader Links */}
              <div className="rounded-xl border border-border/80 bg-background/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Assigned Reading
                  </div>
                  <div className="font-mono text-xl font-bold tabular-nums text-foreground mt-0.5">
                    Pages {activeDay.mushafStartPage}–{activeDay.mushafEndPage}
                    <span className="text-sm font-normal text-muted-foreground ml-2">
                      ({activeDay.pageCount} pages)
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/mushaf/${activeDay.mushafStartPage}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2.5 min-h-[44px] text-xs font-semibold text-foreground hover:border-primary/40 transition-colors"
                  >
                    <BookOpen size={14} className="text-primary" aria-hidden="true" />
                    Open Mushaf p. {activeDay.mushafStartPage}
                  </Link>
                  <Link
                    href={`/listen?surah=${activeDay.surahId}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2.5 min-h-[44px] text-xs font-semibold text-foreground hover:border-primary/40 transition-colors"
                  >
                    <Headphones size={14} className="text-primary" aria-hidden="true" />
                    Listen
                  </Link>
                </div>
              </div>

              {/* Per-prayer checklist when enabled */}
              {plan.style === "per-prayer" && activeDay.chunks && (
                <div className="space-y-2 pt-1">
                  <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    5-Prayer Breakdown
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                    {activeDay.chunks.map((chunk) => (
                      <div
                        key={chunk.prayer}
                        className={`rounded-xl border p-3 transition-colors flex flex-col justify-between gap-2 ${
                          chunk.completed
                            ? "border-primary/40 bg-primary/10"
                            : "border-border bg-background/60"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleChunk(activeDay.day, chunk.prayer)}
                          className="flex items-start justify-between gap-2 text-left w-full cursor-pointer min-h-[40px]"
                        >
                          <div>
                            <div className="text-xs font-semibold text-foreground">{chunk.prayer}</div>
                            <div className="text-[11px] font-mono tabular-nums text-muted-foreground mt-0.5">
                              {formatMushafRange(chunk.mushafStartPage, chunk.mushafEndPage)} ({chunk.pageCount}p)
                            </div>
                          </div>
                          <span
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                              chunk.completed
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-card text-transparent"
                            }`}
                          >
                            <Check size={12} aria-hidden="true" />
                          </span>
                        </button>

                        <Link
                          href={`/mushaf/${chunk.mushafStartPage}`}
                          className="text-[11px] font-medium text-primary hover:underline"
                        >
                          Open p. {chunk.mushafStartPage} →
                        </Link>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Full Schedule Grid */}
            <section aria-labelledby="khatam-grid-heading" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 id="khatam-grid-heading" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Full Schedule ({schedule.length} Days)
                </h2>
                {currentRamadanDay !== null && schedule.some((d) => d.day === currentRamadanDay) && (
                  <button
                    type="button"
                    onClick={() => setSelectedDay(currentRamadanDay)}
                    className="text-xs font-medium text-primary hover:underline cursor-pointer"
                  >
                    Jump to Day {currentRamadanDay}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-6 gap-2.5">
                {schedule.map((item) => {
                  const isSelected = item.day === activeDay.day;
                  const isToday = currentRamadanDay === item.day;
                  return (
                    <div
                      key={item.day}
                      className={`rounded-xl border p-3 transition-colors flex flex-col justify-between gap-2 ${
                        item.completed
                          ? "border-primary/40 bg-primary/10"
                          : isSelected
                            ? "border-foreground/40 bg-card"
                            : "border-border bg-card hover:border-primary/30"
                      } ${isSelected ? "ring-1 ring-primary/30" : ""}`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedDay(item.day)}
                          className="text-left flex-1 cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-foreground">Day {item.day}</span>
                            {isToday && (
                              <span className="h-1.5 w-1.5 rounded-full bg-primary" title="Today" />
                            )}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-muted-foreground mt-0.5">
                            {formatMushafRange(item.mushafStartPage, item.mushafEndPage)}
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleDay(item.day)}
                          aria-label={
                            item.completed ? `Mark Day ${item.day} incomplete` : `Mark Day ${item.day} complete`
                          }
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                            item.completed
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background/80 text-muted-foreground hover:border-primary/50"
                          }`}
                        >
                          <Check size={12} aria-hidden="true" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedDay(item.day)}
                        className="text-left text-[11px] text-muted-foreground truncate cursor-pointer"
                      >
                        {formatJuzRange(item.juzStart, item.juzEnd)}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </main>

      <footer className="border-t border-border/60 py-6 mt-auto">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>Aayah Studio · Ramadan Khatam Planner</span>
          <SocialLinks variant="default" />
        </div>
      </footer>
    </div>
  );
}
