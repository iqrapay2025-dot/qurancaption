"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  Edit2,
  Flame,
  Headphones,
  Layers,
  PauseCircle,
  PlayCircle,
  Settings,
  TrendingUp,
} from "lucide-react";
import {
  DailySchedule,
  PlannerPlan,
  PlannerProgressStats,
  PlannerUnit,
  StrengthRating,
  UnitRecord,
} from "@/lib/planner/types";
import { formatPlanDate, getPaceEstimate } from "@/lib/planner/pace";
import { PlannerGrowthIllustration, REDESIGN_PHOTOS } from "@/components/illustrations/RedesignMedia";
import { EditorialEyebrow } from "@/components/ui/EditorialPrimitives";
import { generateMushafUnits } from "@/lib/planner/mushaf-grid";
import {
  generateToday,
  setBacklogSpread,
  skipDay,
  togglePausePlan,
} from "@/lib/planner/scheduler";
import { addDays, applyRevisionRating, applySabaqResult } from "@/lib/planner/spaced-repetition";
import {
  calculatePlannerStats,
  loadPlan,
  loadRecords,
  savePlan,
  saveRecords,
} from "@/lib/planner/storage";
import { useSession } from "@/lib/app/client";
import { useTour } from "@/components/tour/TourProvider";
import {
  hasSessionTourStarted,
  isTourCompleted,
  markSessionTourStarted,
} from "@/lib/tours/storage";
import { isTourRunning } from "@/lib/tours/runner";
import {
  CoachGuidanceBanner,
  DonutBreakdownCard,
  KpiQuadCard,
  MonthlyHifzCalendarCard,
  PaceTrendChartCard,
  type KpiQuadItem,
  type TrendPoint,
} from "@/components/dashboard/AnalyticsPrimitives";
import { PlannerShell } from "./PlannerShell";
import { PracticeModal } from "./PracticeModal";

function formatDisplayDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function getShortWeekday(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
}

export function PlannerToday() {
  const { user, ready: sessionReady } = useSession();
  const { startTour } = useTour();
  const [plan, setPlan] = useState<PlannerPlan | null>(null);
  const [records, setRecords] = useState<Record<string, UnitRecord>>({});
  const [allUnits, setAllUnits] = useState<PlannerUnit[]>([]);
  const [schedule, setSchedule] = useState<DailySchedule | null>(null);
  const [stats, setStats] = useState<PlannerProgressStats | null>(null);
  const [activeTab, setActiveTab] = useState<"all" | "sabaq" | "sabqi" | "manzil">("all");
  const [viewMode, setViewMode] = useState<"today" | "week">("today");

  // User display name customization
  const [customName, setCustomName] = useState<string>("");
  const [isEditingName, setIsEditingName] = useState<boolean>(false);
  const [tempNameInput, setTempNameInput] = useState<string>("");

  const [currentDate, setCurrentDate] = useState<string>(() => {
    return new Date().toISOString().split("T")[0];
  });

  // Active Practice modal unit
  const [practiceUnit, setPracticeUnit] = useState<PlannerUnit | null>(null);

  const plannerAutoTourCheckedRef = useRef(false);
  const startTourRef = useRef(startTour);
  startTourRef.current = startTour;

  // Rating modal/prompt state
  const [ratingTarget, setRatingTarget] = useState<{
    unit: PlannerUnit;
    type: "sabaq" | "sabqi" | "manzil";
  } | null>(null);

  // Load plan, records, and user preferences on mount
  useEffect(() => {
    const p = loadPlan();
    setPlan(p);
    const r = loadRecords();
    setRecords(r);

    if (typeof window !== "undefined") {
      const saved =
        localStorage.getItem("qcs-qari-name") ||
        localStorage.getItem("qcs-user-name") ||
        localStorage.getItem("userName");
      if (saved) {
        setCustomName(saved);
        setTempNameInput(saved);
      }
    }
  }, []);

  useEffect(() => {
    if (!customName && user?.name) {
      setTempNameInput(user.name);
    }
  }, [user?.name, customName]);

  // Generate units and schedule whenever plan, records, or currentDate changes
  useEffect(() => {
    if (!plan) return;
    const units = generateMushafUnits(plan.dailyLessonSize, plan.direction);
    setAllUnits(units);

    const sched = generateToday(plan, units, currentDate, records);
    setSchedule(sched);

    const st = calculatePlannerStats(plan, units, records, currentDate);
    setStats(st);
  }, [plan, records, currentDate]);

  // Auto-launch the dashboard tour right after creating a plan, or on first dashboard visit
  const hasDashboardReady = Boolean(plan && schedule && viewMode === "today" && (!sessionReady || user));
  useEffect(() => {
    if (typeof window === "undefined" || !hasDashboardReady || plannerAutoTourCheckedRef.current) {
      return;
    }

    const searchParams = new URLSearchParams(window.location.search);
    if (searchParams.get("tour")) {
      plannerAutoTourCheckedRef.current = true;
      return;
    }

    let justCreated = false;
    try {
      justCreated = sessionStorage.getItem("qcs-planner-just-created") === "1";
    } catch {}

    const shouldLaunch =
      justCreated || (!isTourCompleted("planner") && !hasSessionTourStarted());
    if (!shouldLaunch) {
      plannerAutoTourCheckedRef.current = true;
      return;
    }

    const targetEl = document.querySelector('[data-tour="planner-sabaq"]');
    if (!targetEl) return;

    plannerAutoTourCheckedRef.current = true;
    if (justCreated) {
      try {
        sessionStorage.removeItem("qcs-planner-just-created");
      } catch {}
    }

    const timer = window.setTimeout(() => {
      if (isTourRunning()) return;
      const dialog = document.querySelector('dialog[open], [role="dialog"]');
      const cookieBanner = document.getElementById("cookie-consent-banner");
      if (!justCreated && (dialog || cookieBanner)) return;
      markSessionTourStarted();
      void startTourRef.current("planner");
    }, 350);

    return () => {
      window.clearTimeout(timer);
    };
  }, [hasDashboardReady]);

  const handleTogglePause = () => {
    if (!plan) return;
    const updated = togglePausePlan(plan);
    setPlan(updated);
    savePlan(updated);
  };

  const handleSkipToday = () => {
    if (!plan) return;
    const updated = skipDay(plan, currentDate);
    setPlan(updated);
    savePlan(updated);
  };

  const handleBacklogSpread = (spreadDays: 3 | 5 | 7) => {
    if (!plan) return;
    const updated = setBacklogSpread(plan, spreadDays);
    setPlan(updated);
    savePlan(updated);
  };

  const handleSabaqChoice = (choice: "yes" | "partly") => {
    if (!ratingTarget || !ratingTarget.unit) return;
    const unitId = ratingTarget.unit.id;
    const currentRec: UnitRecord = records[unitId] || {
      id: unitId,
      status: "new",
      interval: 1,
      strength: "okay",
      history: [],
    };

    const nextRec = applySabaqResult(currentRec, choice, currentDate);
    const updatedRecords = { ...records, [unitId]: nextRec };
    setRecords(updatedRecords);
    saveRecords(updatedRecords);
    setRatingTarget(null);
  };

  const handleRevisionRating = (rating: StrengthRating) => {
    if (!ratingTarget || !ratingTarget.unit) return;
    const unitId = ratingTarget.unit.id;
    const currentRec: UnitRecord = records[unitId] || {
      id: unitId,
      status: "learning",
      interval: 1,
      strength: "okay",
      history: [],
    };

    const taskType = ratingTarget.type === "manzil" ? "manzil" : "sabqi";
    const nextRec = applyRevisionRating(currentRec, rating, currentDate, taskType);
    const updatedRecords = { ...records, [unitId]: nextRec };
    setRecords(updatedRecords);
    saveRecords(updatedRecords);
    setRatingTarget(null);
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good Morning";
    if (hour < 17) return "Good Afternoon";
    return "Good Evening";
  };

  const displayName = customName || user?.name || "Qari";

  // Active history dates + 14-day session counts
  const { activeDateSet, trendPoints } = useMemo(() => {
    const counts = new Map<string, number>();
    const active = new Set<string>();
    for (const rec of Object.values(records)) {
      for (const h of rec.history) {
        active.add(h.date);
        counts.set(h.date, (counts.get(h.date) ?? 0) + 1);
      }
    }

    const pts: TrendPoint[] = [];
    for (let i = 13; i >= 0; i--) {
      const ds = addDays(currentDate, -i);
      const count = counts.get(ds) ?? 0;
      pts.push({
        label: formatDisplayDate(ds),
        shortLabel: i === 0 ? "Today" : ds.slice(5),
        value: count,
        target: 2,
      });
    }
    return { activeDateSet: active, trendPoints: pts };
  }, [records, currentDate]);

  // 7-day forecast cards (inspired by Weather companion reference)
  const weekSchedules = useMemo(() => {
    if (!plan || allUnits.length === 0) return [];
    const days: Array<{ date: string; schedule: DailySchedule }> = [];
    for (let i = 0; i < 7; i++) {
      const dStr = addDays(currentDate, i);
      days.push({
        date: dStr,
        schedule: generateToday(plan, allUnits, dStr, records),
      });
    }
    return days;
  }, [plan, allUnits, currentDate, records]);

  // If no plan, render setup onboarding prompt
  if (!plan) {
    return (
      <PlannerShell activeTab="today">
        <div className="flex items-center justify-center py-6 sm:py-12">
          <div className="editorial-arrive w-full max-w-lg overflow-hidden rounded-[28px] sm:rounded-[32px] bg-card shadow-2xl border border-border text-center">
            <div className="h-44 w-full overflow-hidden">
              <PlannerGrowthIllustration className="h-full w-full" />
            </div>
            <div className="p-6 sm:p-8 space-y-5">
              <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto shadow-inner -mt-12 relative z-10 ring-4 ring-card">
                <BookOpen size={28} />
              </div>
              <EditorialEyebrow className="justify-center">MEMORIZATION PLANNER</EditorialEyebrow>
              <div className="space-y-2">
                <h1 className="font-display text-2xl font-bold text-foreground">
                  Hifz &amp; Muraja&apos;ah Planner
                </h1>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Organize your daily Quran memorization into Sabaq (new lesson), Sabqi (recent
                  revision), and Manzil (cycle revision).
                </p>
              </div>
              <Link
                href="/planner/setup"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary hover:opacity-95 text-primary-foreground font-bold text-sm shadow-md transition-all"
              >
                Create Your Plan <ChevronRight size={16} />
              </Link>
            </div>
          </div>
        </div>
      </PlannerShell>
    );
  }

  const isSabaqDone = Boolean(schedule?.sabaq && schedule.completedIds.includes(schedule.sabaq.id));
  const completedCount = schedule ? schedule.completedIds.length : 0;
  const totalTasksCount =
    (schedule?.sabaq ? 1 : 0) + (schedule?.sabqi.length || 0) + (schedule?.manzil.length || 0);
  const dailyPct = totalTasksCount > 0 ? Math.round((completedCount / totalTasksCount) * 100) : 100;

  const kpiItems: KpiQuadItem[] = [
    {
      label: "Pages Memorized",
      value: stats?.pagesMemorized ?? 0,
      subValue: "/ 604",
      delta: stats
        ? `${Math.round((stats.pagesMemorized / 604) * 100)}% of Mushaf`
        : "0% of Mushaf",
      tone: (stats?.pagesMemorized ?? 0) > 0 ? "positive" : "neutral",
      icon: BookOpen,
    },
    {
      label: "Active Streak",
      value: `${stats?.currentStreak ?? 0}d`,
      delta: `Best: ${stats?.bestStreak ?? 0} days`,
      tone: (stats?.currentStreak ?? 0) > 0 ? "positive" : "neutral",
      icon: Flame,
    },
    {
      label: "30-Day Consistency",
      value: `${stats?.consistencyLast30Days ?? 0}%`,
      delta: `${activeDateSet.size} active days`,
      tone: (stats?.consistencyLast30Days ?? 0) >= 50 ? "positive" : "neutral",
      icon: TrendingUp,
    },
    {
      label: "Today's Tasks",
      value: `${completedCount}/${totalTasksCount}`,
      delta:
        schedule && schedule.backlog.length > 0
          ? `${schedule.backlog.length} overdue`
          : `${dailyPct}% complete`,
      tone:
        schedule && schedule.backlog.length > 0
          ? "attention"
          : completedCount === totalTasksCount && totalTasksCount > 0
            ? "positive"
            : "neutral",
      icon: CheckCircle2,
    },
  ];

  const trackedTotal =
    (stats?.pagesMemorized ?? 0) + (stats?.pagesLearning ?? 0) + (stats?.pagesWeak ?? 0);
  const retentionRate =
    trackedTotal > 0
      ? Math.round(((stats?.pagesMemorized ?? 0) / trackedTotal) * 100)
      : 100;

  return (
    <PlannerShell activeTab="today" sabaqStartPage={schedule?.sabaq?.startPage || 1}>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT / MAIN BENTO WORKSPACE (8 COLS) */}
        <div className="xl:col-span-8 space-y-6 min-w-0">
          {/* Rounded Deep Navy Architectural Hero Card */}
          <header className="editorial-arrive relative overflow-hidden rounded-2xl border border-[#263662] bg-[#0c1329] p-5 sm:p-7 text-white shadow-xl flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <img
              src={REDESIGN_PHOTOS.madinahDawn}
              alt="Peaceful mosque courtyard in warm morning light"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0c1329]/95 via-[#0c1329]/84 to-[#0c1329]/55" />

            <div className="relative z-10 space-y-2.5 min-w-0">
              <EditorialEyebrow darkSurface>HIFZ &amp; MURAJA&apos;AH DASHBOARD</EditorialEyebrow>

              <div className="flex flex-wrap items-center gap-2 text-xs text-[#9aa6c4]">
                <span className="inline-flex items-center gap-1 rounded-full border border-[#263662] bg-[#141e3d] px-2.5 py-0.5 font-medium text-[#eef2fb]">
                  <Calendar size={12} className="text-[#4cd68a]" aria-hidden="true" />
                  <span>{formatDisplayDate(currentDate)}</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#2ebd6e]/20 px-2.5 py-0.5 font-semibold text-[#4cd68a]">
                  <Flame size={12} aria-hidden="true" />
                  <span>{stats?.currentStreak ?? 0}d streak</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (viewMode !== "today") {
                      setViewMode("today");
                      window.setTimeout(() => void startTour("planner"), 80);
                    } else {
                      void startTour("planner");
                    }
                  }}
                  aria-label="Start dashboard tour guide"
                  title="Walk through your Hifz dashboard"
                  className="inline-flex items-center gap-1 rounded-full border border-[#263662] bg-[#141e3d] px-2.5 py-0.5 font-semibold text-[#eef2fb] hover:border-[#2ebd6e] hover:text-[#4cd68a] transition-colors cursor-pointer"
                >
                  <Compass size={12} className="text-[#4cd68a]" aria-hidden="true" />
                  <span>Tour Guide</span>
                </button>
              </div>

              {isEditingName ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const trimmed = tempNameInput.trim();
                    if (trimmed) {
                      setCustomName(trimmed);
                      if (typeof window !== "undefined") {
                        localStorage.setItem("qcs-qari-name", trimmed);
                      }
                    }
                    setIsEditingName(false);
                  }}
                  className="flex items-center gap-2 flex-wrap"
                >
                  <span className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                    {getGreeting()},
                  </span>
                  <input
                    type="text"
                    value={tempNameInput}
                    onChange={(e) => setTempNameInput(e.target.value)}
                    placeholder="Your name"
                    className="px-2.5 py-1 rounded-lg border border-[#263662] bg-[#141e3d] text-base font-bold text-white focus:outline-none focus:ring-2 focus:ring-[#2ebd6e] w-36"
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-[#2ebd6e] text-[#0c1329] text-xs font-extrabold cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditingName(false)}
                    className="text-xs text-[#9aa6c4] hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                    {getGreeting()}, {displayName}
                  </h1>
                  <button
                    type="button"
                    onClick={() => {
                      setTempNameInput(displayName === "Qari" ? "" : displayName);
                      setIsEditingName(true);
                    }}
                    title="Change your name"
                    aria-label="Edit display name"
                    className="p-1.5 rounded-lg text-[#9aa6c4] hover:text-white hover:bg-[#141e3d] transition-colors cursor-pointer"
                  >
                    <Edit2 size={13} />
                  </button>
                </div>
              )}

              <p className="text-xs sm:text-sm text-[#9aa6c4] max-w-xl">
                Pace:{" "}
                <strong className="text-white">
                  {plan.paceName || getPaceEstimate(plan.dailyLessonSize).defaultPaceName}
                </strong>{" "}
                · {plan.dailyLessonSize} lines/day ·{" "}
                {getPaceEstimate(plan.dailyLessonSize).timeEstimate}
              </p>
            </div>

            {/* Right Controls inside Hero: Today | Week toggle + Daily Progress */}
            <div className="relative z-10 flex flex-col items-start lg:items-end gap-3 shrink-0">
              <div
                className="inline-flex items-center rounded-full border border-[#263662] bg-[#141e3d]/90 p-1"
                role="tablist"
                aria-label="Schedule view"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === "today"}
                  onClick={() => setViewMode("today")}
                  className={`rounded-full px-3.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                    viewMode === "today"
                      ? "bg-[#2ebd6e] text-[#0c1329]"
                      : "text-[#eef2fb] hover:text-[#4cd68a]"
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === "week"}
                  onClick={() => setViewMode("week")}
                  className={`rounded-full px-3.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                    viewMode === "week"
                      ? "bg-[#2ebd6e] text-[#0c1329]"
                      : "text-[#eef2fb] hover:text-[#4cd68a]"
                  }`}
                >
                  Week
                </button>
              </div>

              <div className="rounded-xl border border-[#263662] bg-[#141e3d]/85 px-3.5 py-2.5 text-left lg:text-right">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9aa6c4]">
                  Today&apos;s Completion
                </div>
                <div className="font-mono text-lg font-extrabold tabular-nums text-[#4cd68a]">
                  {completedCount} / {totalTasksCount} tasks ({dailyPct}%)
                </div>
              </div>
            </div>
          </header>

          {/* Paused / Backlog Shortfall Guidance */}
          {plan.paused && (
            <CoachGuidanceBanner
              tone="navy"
              title="Plan Paused"
              description="Your new Sabaq lessons are paused while you catch up or rest. Resume whenever you are ready."
              actions={
                <button
                  type="button"
                  onClick={handleTogglePause}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2ebd6e] text-[#0c1329] px-3.5 py-2 text-xs font-extrabold cursor-pointer"
                >
                  <PlayCircle size={14} aria-hidden="true" />
                  <span>Resume Plan</span>
                </button>
              }
            />
          )}

          {schedule && schedule.backlog.length > 0 && (
            <CoachGuidanceBanner
              tone="amber"
              title="Overdue Revision Catch-Up"
              description={`You have ${schedule.backlog.length} overdue ${
                schedule.backlog.length === 1 ? "portion" : "portions"
              }. Prioritize weak items first or spread the catch-up gently across multiple days:`}
              actions={
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-muted-foreground mr-0.5">
                    Spread:
                  </span>
                  {([3, 5, 7] as const).map((days) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => handleBacklogSpread(days)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                        plan.backlogSpreadDays === days
                          ? "border-amber-600 bg-amber-600 text-white"
                          : "border-amber-500/35 bg-card text-foreground hover:bg-amber-500/10"
                      }`}
                    >
                      {days}d
                    </button>
                  ))}
                </div>
              }
            />
          )}

          {viewMode === "week" ? (
            /* 7-DAY FORECAST VIEW */
            <section aria-label="7-day study forecast" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-foreground">
                    7-Day Study Forecast
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Tap any day to open its Sabaq, Sabqi, and Manzil queue.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {weekSchedules.map((dayEntry, idx) => {
                  const s = dayEntry.schedule;
                  const count =
                    (s.sabaq ? 1 : 0) + s.sabqi.length + s.manzil.length;
                  const done = s.completedIds.length;
                  const isTodayCard = idx === 0;
                  return (
                    <button
                      key={dayEntry.date}
                      type="button"
                      onClick={() => {
                        setCurrentDate(dayEntry.date);
                        setViewMode("today");
                      }}
                      className={`text-left rounded-2xl border p-4 transition-all cursor-pointer space-y-3 ${
                        isTodayCard
                          ? "border-primary bg-primary/5 shadow-xs"
                          : "border-border bg-card hover:border-primary/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-foreground">
                            {getShortWeekday(dayEntry.date)} · {dayEntry.date.slice(5)}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {s.isPaused
                              ? "Paused"
                              : s.isSkipped
                                ? "Skipped"
                                : s.isStudyDay
                                  ? "Study Day"
                                  : "Revision & Rest"}
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
                            isTodayCard
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {done}/{count}
                        </span>
                      </div>

                      <div className="space-y-1 text-xs">
                        <div className="font-semibold text-foreground truncate">
                          {s.sabaq ? `Sabaq: ${s.sabaq.label}` : "No new Sabaq"}
                        </div>
                        <div className="text-[11px] text-muted-foreground font-mono tabular-nums">
                          {s.sabqi.length} Sabqi · {s.manzil.length} Manzil
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : (
            /* TODAY BENTO VIEW */
            <>
              {/* Analytics Row: 2x2 KPI Summary + Retention Health Donut */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
                <KpiQuadCard
                  title="Hifz Overview"
                  items={kpiItems}
                  className="md:col-span-6"
                />

                <DonutBreakdownCard
                  title="Retention Health"
                  subtitle="Status breakdown across all tracked Mushaf pages"
                  centerValue={`${retentionRate}%`}
                  centerLabel={trackedTotal > 0 ? `${trackedTotal}p tracked` : "Ready to start"}
                  segments={[
                    {
                      id: "memorized",
                      label: "Solid (Memorized)",
                      value: stats?.pagesMemorized ?? 0,
                      displayValue: `${stats?.pagesMemorized ?? 0}p`,
                      dotClass: "bg-primary",
                      strokeClass: "text-primary",
                      icon: Award,
                    },
                    {
                      id: "learning",
                      label: "Recent (Sabqi)",
                      value: stats?.pagesLearning ?? 0,
                      displayValue: `${stats?.pagesLearning ?? 0}p`,
                      dotClass: "bg-[#1a2547] dark:bg-sky-400",
                      strokeClass: "text-[#1a2547] dark:text-sky-400",
                      icon: Layers,
                    },
                    {
                      id: "weak",
                      label: "Needs Review",
                      value: stats?.pagesWeak ?? 0,
                      displayValue: `${stats?.pagesWeak ?? 0}p`,
                      dotClass: "bg-amber-500",
                      strokeClass: "text-amber-500",
                      icon: Flame,
                    },
                  ]}
                  footer={
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">
                        Remaining: {Math.max(0, 604 - trackedTotal)}p
                      </span>
                      <Link
                        href="/planner/progress"
                        className="font-semibold text-primary hover:underline inline-flex items-center gap-1"
                      >
                        <span>604-Page Grid</span>
                        <ArrowRight size={12} aria-hidden="true" />
                      </Link>
                    </div>
                  }
                  className="md:col-span-6"
                />
              </div>

              {/* 3 CORE FOCUS CARDS: SABAQ / SABQI / MANZIL */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* SABAQ CARD (Featured Emerald Accent) */}
                <div
                  data-tour="planner-sabaq"
                  className="rounded-2xl border border-[#2ebd6e]/40 bg-[#0c1329] text-white p-5 shadow-md flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2ebd6e]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#4cd68a]">
                        1 · Sabaq (New Lesson)
                      </span>
                      {isSabaqDone && (
                        <span className="text-[11px] font-bold text-[#4cd68a]">Done ✓</span>
                      )}
                    </div>

                    {schedule?.sabaq ? (
                      <>
                        <h3 className="font-display text-base font-bold text-white leading-snug">
                          {schedule.sabaq.label}
                        </h3>
                        <p className="text-xs text-[#9aa6c4] font-mono tabular-nums">
                          Page {schedule.sabaq.startPage} · Lines {schedule.sabaq.startLine}–
                          {schedule.sabaq.endLine}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-[#9aa6c4] leading-relaxed">
                        No new lesson scheduled today. Focus on strengthening Sabqi and Manzil.
                      </p>
                    )}
                  </div>

                  {schedule?.sabaq ? (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setRatingTarget({ unit: schedule.sabaq!, type: "sabaq" })}
                        className="px-3 py-1.5 rounded-lg bg-[#2ebd6e] text-[#0c1329] font-extrabold text-xs hover:bg-[#4cd68a] transition-colors inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check size={13} />
                        <span>{isSabaqDone ? "Done ✓" : "Mark Done"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPracticeUnit(schedule.sabaq)}
                        className="p-2 rounded-lg border border-[#263662] bg-[#141e3d] text-white hover:border-[#2ebd6e] transition-colors cursor-pointer"
                        title="Practice & Repeat"
                      >
                        <Headphones size={14} />
                      </button>
                      <Link
                        href={`/mushaf/${schedule.sabaq.startPage}?lines=${schedule.sabaq.startLine}-${schedule.sabaq.endLine}`}
                        className="p-2 rounded-lg border border-[#263662] bg-[#141e3d] text-white hover:border-[#2ebd6e] transition-colors"
                        title="Open in Mushaf"
                      >
                        <BookOpen size={14} />
                      </Link>
                    </div>
                  ) : (
                    <span className="text-[11px] text-[#9aa6c4]">Rest / Revision Day</span>
                  )}
                </div>

                {/* SABQI CARD */}
                <div
                  data-tour="planner-sabqi"
                  className="rounded-2xl border border-border bg-card p-5 shadow-xs flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                        2 · Sabqi (Recent)
                      </span>
                      <span className="font-mono text-xs font-bold text-foreground">
                        {schedule?.sabqi.length || 0} due
                      </span>
                    </div>
                    <h3 className="font-display text-base font-bold text-foreground">
                      Last {plan.sabqiDays || 5} Days
                    </h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {schedule && schedule.sabqi.length > 0
                        ? `Next: ${schedule.sabqi[0].label}`
                        : "All recent memorization is up to date."}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {schedule && schedule.sabqi.length > 0 ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setRatingTarget({ unit: schedule.sabqi[0], type: "sabqi" })}
                          className="px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 font-bold text-xs hover:bg-amber-500/25 transition-colors cursor-pointer"
                        >
                          Rate Next
                        </button>
                        <button
                          type="button"
                          onClick={() => setPracticeUnit(schedule.sabqi[0])}
                          className="p-2 rounded-lg border border-border bg-background hover:bg-muted text-foreground transition-colors cursor-pointer"
                          title="Practice Sabqi"
                        >
                          <Headphones size={14} />
                        </button>
                      </>
                    ) : (
                      <span className="text-xs font-semibold text-primary">Up to date ✓</span>
                    )}
                  </div>
                </div>

                {/* MANZIL CARD */}
                <div
                  data-tour="planner-manzil"
                  className="rounded-2xl border border-border bg-card p-5 shadow-xs flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary">
                        3 · Manzil (Cycle)
                      </span>
                      <span className="font-mono text-xs font-bold text-foreground">
                        {schedule?.manzil.length || 0} due
                      </span>
                    </div>
                    <h3 className="font-display text-base font-bold text-foreground">
                      {plan.manzilCycleDays || 30}-Day Rotation
                    </h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {schedule && schedule.manzil.length > 0
                        ? `Next: ${schedule.manzil[0].label}`
                        : "Long-term revision cycle is caught up."}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {schedule && schedule.manzil.length > 0 ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setRatingTarget({ unit: schedule.manzil[0], type: "manzil" })
                          }
                          className="px-3 py-1.5 rounded-lg bg-primary/10 text-primary border border-primary/30 font-bold text-xs hover:bg-primary/20 transition-colors cursor-pointer"
                        >
                          Rate Next
                        </button>
                        <button
                          type="button"
                          onClick={() => setPracticeUnit(schedule.manzil[0])}
                          className="p-2 rounded-lg border border-border bg-background hover:bg-muted text-foreground transition-colors cursor-pointer"
                          title="Practice Manzil"
                        >
                          <Headphones size={14} />
                        </button>
                      </>
                    ) : (
                      <span className="text-xs font-semibold text-primary">All revised ✓</span>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* DETAILED ACTIVE PORTIONS QUEUE */}
          <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/70 pb-3">
              <div className="overflow-x-auto no-scrollbar flex items-center gap-1.5 max-w-full">
                {(
                  [
                    { id: "all", label: `All Tasks (${totalTasksCount})` },
                    { id: "sabaq", label: `Sabaq (${schedule?.sabaq ? 1 : 0})` },
                    { id: "sabqi", label: `Sabqi (${schedule?.sabqi.length || 0})` },
                    { id: "manzil", label: `Manzil (${schedule?.manzil.length || 0})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`text-xs font-bold px-3 py-1.5 rounded-xl whitespace-nowrap transition-all cursor-pointer ${
                      activeTab === tab.id
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3 text-xs text-muted-foreground shrink-0">
                <button
                  type="button"
                  onClick={handleSkipToday}
                  className="hover:text-foreground transition-colors cursor-pointer"
                >
                  Skip Day
                </button>
                <button
                  type="button"
                  onClick={handleTogglePause}
                  className="inline-flex items-center gap-1 hover:text-foreground transition-colors cursor-pointer"
                >
                  {plan.paused ? (
                    <>
                      <PlayCircle size={13} aria-hidden="true" />
                      <span>Resume Plan</span>
                    </>
                  ) : (
                    <>
                      <PauseCircle size={13} aria-hidden="true" />
                      <span>Pause Plan</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {/* SABAQ ITEM */}
              {(activeTab === "all" || activeTab === "sabaq") && schedule?.sabaq && (
                <div className="p-3.5 sm:p-4 rounded-xl bg-background/60 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start sm:items-center gap-3">
                    <span className="w-2.5 h-2.5 rounded-full bg-primary shrink-0 mt-1 sm:mt-0" />
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] uppercase font-extrabold text-primary tracking-wider">
                          1. Sabaq
                        </span>
                        <span className="text-xs font-bold text-foreground">
                          {schedule.sabaq.label}
                        </span>
                      </div>
                      <span className="text-xs text-muted-foreground block mt-0.5 font-mono tabular-nums">
                        Page {schedule.sabaq.startPage} · Lines {schedule.sabaq.startLine}–
                        {schedule.sabaq.endLine}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 sm:flex items-center gap-2 shrink-0 w-full sm:w-auto">
                    <Link
                      href={`/mushaf/${schedule.sabaq.startPage}?lines=${schedule.sabaq.startLine}-${schedule.sabaq.endLine}`}
                      className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition-colors"
                    >
                      <BookOpen size={13} className="text-primary" /> Mushaf
                    </Link>

                    <button
                      type="button"
                      onClick={() => setPracticeUnit(schedule.sabaq)}
                      className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition-colors cursor-pointer"
                    >
                      <Headphones size={13} className="text-primary" /> Practice
                    </button>

                    <button
                      type="button"
                      onClick={() => setRatingTarget({ unit: schedule.sabaq!, type: "sabaq" })}
                      className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        isSabaqDone
                          ? "bg-primary text-primary-foreground"
                          : "bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground"
                      }`}
                    >
                      <CheckCircle2 size={13} />
                      {isSabaqDone ? "Done ✓" : "Mark Done"}
                    </button>
                  </div>
                </div>
              )}

              {/* SABQI ITEMS */}
              {(activeTab === "all" || activeTab === "sabqi") &&
                schedule &&
                schedule.sabqi.map((u) => {
                  const isDone = schedule.completedIds.includes(u.id);
                  const rec = records[u.id];

                  return (
                    <div
                      key={u.id}
                      className="p-3.5 sm:p-4 rounded-xl bg-background/60 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start sm:items-center gap-3">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0 mt-1 sm:mt-0" />
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[11px] uppercase font-extrabold text-amber-700 dark:text-amber-400 tracking-wider">
                              2. Sabqi
                            </span>
                            <span className="text-xs font-bold text-foreground">{u.label}</span>
                            {rec?.strength === "weak" && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                Needs Review
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-muted-foreground block mt-0.5 font-mono tabular-nums">
                            Page {u.startPage} · Lines {u.startLine}–{u.endLine} · Interval{" "}
                            {rec?.interval || 1}d
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 sm:flex items-center gap-2 shrink-0 w-full sm:w-auto">
                        <Link
                          href={`/mushaf/${u.startPage}?lines=${u.startLine}-${u.endLine}`}
                          className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition-colors"
                        >
                          <BookOpen size={13} className="text-amber-600" /> Mushaf
                        </Link>

                        <button
                          type="button"
                          onClick={() => setPracticeUnit(u)}
                          className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition-colors cursor-pointer"
                        >
                          <Headphones size={13} className="text-amber-600" /> Practice
                        </button>

                        <button
                          type="button"
                          onClick={() => setRatingTarget({ unit: u, type: "sabqi" })}
                          className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            isDone
                              ? "bg-amber-600 text-white"
                              : "bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-600 hover:text-white"
                          }`}
                        >
                          <CheckCircle2 size={13} />
                          {isDone ? "Done ✓" : "Rate"}
                        </button>
                      </div>
                    </div>
                  );
                })}

              {/* MANZIL ITEMS */}
              {(activeTab === "all" || activeTab === "manzil") &&
                schedule &&
                schedule.manzil.map((u) => {
                  const isDone = schedule.completedIds.includes(u.id);

                  return (
                    <div
                      key={u.id}
                      className="p-3.5 sm:p-4 rounded-xl bg-background/60 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start sm:items-center gap-3">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#1a2547] dark:bg-sky-400 shrink-0 mt-1 sm:mt-0" />
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[11px] uppercase font-extrabold text-foreground/80 tracking-wider">
                              3. Manzil
                            </span>
                            <span className="text-xs font-bold text-foreground">{u.label}</span>
                          </div>
                          <span className="text-xs text-muted-foreground block mt-0.5 font-mono tabular-nums">
                            Page {u.startPage} · Lines {u.startLine}–{u.endLine}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 sm:flex items-center gap-2 shrink-0 w-full sm:w-auto">
                        <Link
                          href={`/mushaf/${u.startPage}?lines=${u.startLine}-${u.endLine}`}
                          className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition-colors"
                        >
                          <BookOpen size={13} className="text-primary" /> Mushaf
                        </Link>

                        <button
                          type="button"
                          onClick={() => setPracticeUnit(u)}
                          className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition-colors cursor-pointer"
                        >
                          <Headphones size={13} className="text-primary" /> Practice
                        </button>

                        <button
                          type="button"
                          onClick={() => setRatingTarget({ unit: u, type: "manzil" })}
                          className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            isDone
                              ? "bg-primary text-primary-foreground"
                              : "bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground"
                          }`}
                        >
                          <CheckCircle2 size={13} />
                          {isDone ? "Done ✓" : "Rate"}
                        </button>
                      </div>
                    </div>
                  );
                })}

              {totalTasksCount === 0 && (
                <div className="rounded-xl border border-border/70 bg-muted/30 p-5 text-center text-xs text-muted-foreground">
                  No tasks scheduled for {formatDisplayDate(currentDate)}. Use the calendar or Week
                  view to check upcoming days.
                </div>
              )}
            </div>
          </section>
        </div>

        {/* RIGHT COMPANION RAIL (4 COLS) */}
        <aside className="xl:col-span-4 space-y-5 min-w-0">
          <MonthlyHifzCalendarCard
            selectedDate={currentDate}
            onSelectDate={setCurrentDate}
            activeDateSet={activeDateSet}
            studyDays={plan.studyDays}
          />

          <PaceTrendChartCard
            title="14-Day Revision Rhythm"
            subtitle="Completed Sabaq, Sabqi, and Manzil ratings per day."
            points={trendPoints}
            unitLabel="sessions"
            actionHref="/planner/progress"
            actionLabel="Full Report"
            emptyHint="Complete or rate today's portions to start plotting your daily consistency curve."
            compact
          />

          {/* Pace Forecast & Quick Companion Links */}
          <section
            data-tour="planner-forecast"
            className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4"
          >
            <div className="space-y-2.5">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-primary">
                  <Clock size={12} aria-hidden="true" />
                  <span>Pace Forecast</span>
                </div>
                <h3 className="font-display text-base font-bold text-foreground">
                  {stats?.estimatedCompletionDate
                    ? `Est. finish: ${formatPlanDate(stats.estimatedCompletionDate)}`
                    : "Steady Daily Revision"}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {plan.dailyLessonSize} lines/day across {plan.studyDays.length} study days/week.
                </p>
              </div>

              <dl className="rounded-xl border border-border/70 bg-muted/30 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Plan Started</dt>
                  <dd className="font-semibold text-foreground tabular-nums">
                    {formatPlanDate(stats?.planStartDate ?? plan.createdAt)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Est. Hifz Finish</dt>
                  <dd className="font-semibold text-primary tabular-nums">
                    {stats?.estimatedCompletionDate
                      ? formatPlanDate(stats.estimatedCompletionDate)
                      : "All 604 pages memorized"}
                  </dd>
                </div>
                {stats?.currentCycleEndDate && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">
                      Muraja&apos;ah Cycle Ends{" "}
                      <span className="text-[11px]">({plan.manzilCycleDays || 30}d)</span>
                    </dt>
                    <dd className="font-semibold text-foreground tabular-nums">
                      {formatPlanDate(stats.currentCycleEndDate)}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  const target =
                    schedule?.sabaq || schedule?.sabqi?.[0] || schedule?.manzil?.[0];
                  if (target) setPracticeUnit(target);
                }}
                disabled={!(schedule?.sabaq || schedule?.sabqi?.[0] || schedule?.manzil?.[0])}
                className="w-full rounded-xl bg-primary text-primary-foreground px-4 py-2.5 text-xs font-bold flex items-center justify-between hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Headphones size={14} aria-hidden="true" />
                  <span>Start Audio Practice</span>
                </span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>

              <Link
                href="/planner/progress"
                className="w-full rounded-xl border border-border bg-background/70 px-4 py-2.5 text-xs font-semibold text-foreground flex items-center justify-between hover:border-primary/40 transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <BarChart3 size={14} className="text-primary" aria-hidden="true" />
                  <span>604-Page Progress Matrix</span>
                </span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>

              <Link
                href="/planner/settings"
                className="w-full rounded-xl border border-border bg-background/70 px-4 py-2.5 text-xs font-semibold text-foreground flex items-center justify-between hover:border-primary/40 transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Settings size={14} className="text-primary" aria-hidden="true" />
                  <span>Adjust Pace &amp; Reminders</span>
                </span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </section>
        </aside>
      </div>

      {/* SABAQ OUTCOME MODAL */}
      {ratingTarget && ratingTarget.type === "sabaq" && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in"
        >
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4">
            <h3 className="font-bold text-base text-foreground">Did you memorize today&apos;s lesson?</h3>
            <p className="text-xs text-muted-foreground">{ratingTarget.unit.label}</p>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleSabaqChoice("yes")}
                className="py-2.5 px-3 rounded-xl bg-primary hover:opacity-95 text-primary-foreground font-bold text-xs shadow-xs cursor-pointer"
              >
                Yes, memorized ✓
              </button>

              <button
                type="button"
                onClick={() => handleSabaqChoice("partly")}
                className="py-2.5 px-3 rounded-xl border border-border bg-background hover:bg-muted text-foreground font-semibold text-xs cursor-pointer"
              >
                Partly (Repeat tomorrow)
              </button>
            </div>

            <button
              type="button"
              onClick={() => setRatingTarget(null)}
              className="w-full text-center text-xs text-muted-foreground hover:text-foreground pt-1 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* REVISION RATING MODAL (Sabqi / Manzil) */}
      {ratingTarget && (ratingTarget.type === "sabqi" || ratingTarget.type === "manzil") && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in"
        >
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4">
            <h3 className="font-bold text-base text-foreground">How was your recitation?</h3>
            <p className="text-xs text-muted-foreground">{ratingTarget.unit.label}</p>

            <div className="grid grid-cols-3 gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleRevisionRating("strong")}
                className="p-3 rounded-xl border border-primary/40 bg-primary/10 hover:bg-primary/20 text-primary font-bold text-xs text-center cursor-pointer"
              >
                <div>Strong</div>
                <span className="text-[10px] text-muted-foreground font-normal">Next in 4–10d</span>
              </button>

              <button
                type="button"
                onClick={() => handleRevisionRating("okay")}
                className="p-3 rounded-xl border border-sky-600/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 font-bold text-xs text-center cursor-pointer"
              >
                <div>Okay</div>
                <span className="text-[10px] text-muted-foreground font-normal">Next in 2–4d</span>
              </button>

              <button
                type="button"
                onClick={() => handleRevisionRating("weak")}
                className="p-3 rounded-xl border border-amber-600/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold text-xs text-center cursor-pointer"
              >
                <div>Weak</div>
                <span className="text-[10px] text-muted-foreground font-normal">Due tomorrow</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setRatingTarget(null)}
              className="w-full text-center text-xs text-muted-foreground hover:text-foreground pt-1 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* PRACTICE MODAL */}
      <PracticeModal
        unit={practiceUnit}
        isOpen={practiceUnit !== null}
        onClose={() => setPracticeUnit(null)}
      />
    </PlannerShell>
  );
}
