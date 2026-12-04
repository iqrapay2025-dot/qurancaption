"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Award,
  BookOpen,
  Calendar,
  ChevronLeft,
  Clock,
  Flame,
  Layers,
  TrendingUp,
} from "lucide-react";
import { TOTAL_MUSHAF_PAGES, generateMushafUnits } from "@/lib/planner/mushaf-grid";
import { JUZS_META } from "@/lib/mushaf/data";
import { formatPlanDate } from "@/lib/planner/pace";
import { addDays } from "@/lib/planner/spaced-repetition";
import { calculatePlannerStats, loadPlan, loadRecords } from "@/lib/planner/storage";
import { PlannerPlan, PlannerProgressStats, PlannerUnit, UnitRecord } from "@/lib/planner/types";
import {
  ActivityHeatmapCard,
  DonutBreakdownCard,
  KpiQuadCard,
  PaceTrendChartCard,
  type HeatmapCell,
  type KpiQuadItem,
  type TrendPoint,
} from "@/components/dashboard/AnalyticsPrimitives";
import { PlannerShell } from "./PlannerShell";

export function PlannerProgress() {
  const [plan, setPlan] = useState<PlannerPlan | null>(null);
  const [records, setRecords] = useState<Record<string, UnitRecord>>({});
  const [units, setUnits] = useState<PlannerUnit[]>([]);
  const [stats, setStats] = useState<PlannerProgressStats | null>(null);
  const [filter, setFilter] = useState<"all" | "memorized" | "learning" | "weak" | "new">("all");
  const [selectedJuz, setSelectedJuz] = useState<number | null>(null);
  const [trendRange, setTrendRange] = useState<string>("14d");

  const todayStr = useMemo(() => new Date().toISOString().split("T")[0], []);

  useEffect(() => {
    const p = loadPlan();
    setPlan(p);
    const r = loadRecords();
    setRecords(r);

    const u = generateMushafUnits(p?.dailyLessonSize || 7, p?.direction || "forward");
    setUnits(u);

    const st = calculatePlannerStats(p, u, r, todayStr);
    setStats(st);
  }, [todayStr]);

  // Compute daily activity map from unit records
  const activityByDate = useMemo(() => {
    const counts = new Map<string, number>();
    for (const rec of Object.values(records)) {
      for (const h of rec.history) {
        counts.set(h.date, (counts.get(h.date) ?? 0) + 1);
      }
    }
    return counts;
  }, [records]);

  const heatmapCells: HeatmapCell[] = useMemo(() => {
    const cells: HeatmapCell[] = [];
    for (let i = 27; i >= 0; i--) {
      const ds = addDays(todayStr, -i);
      const count = activityByDate.get(ds) ?? 0;
      const level: 0 | 1 | 2 | 3 | 4 =
        count === 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : count <= 4 ? 3 : 4;
      cells.push({
        id: ds,
        label: String(Number(ds.slice(8, 10))),
        level,
        detail: `${ds} · ${count} ${count === 1 ? "session" : "sessions"} logged`,
        isToday: i === 0,
      });
    }
    return cells;
  }, [activityByDate, todayStr]);

  const trendPoints: TrendPoint[] = useMemo(() => {
    const days = trendRange === "30d" ? 30 : 14;
    const pts: TrendPoint[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const ds = addDays(todayStr, -i);
      pts.push({
        label: ds,
        shortLabel: i === 0 ? "Today" : ds.slice(5),
        value: activityByDate.get(ds) ?? 0,
        target: 2,
      });
    }
    return pts;
  }, [activityByDate, todayStr, trendRange]);

  // Compute status for each page (1 to 604)
  const pageStatusMap = useMemo(() => {
    const map = new Map<number, "memorized" | "learning" | "weak" | "new">();
    for (let page = 1; page <= TOTAL_MUSHAF_PAGES; page++) {
      const pageUnits = units.filter((u) => u.startPage === page);
      if (pageUnits.length === 0) {
        map.set(page, "new");
        continue;
      }

      const statuses = pageUnits.map((u) => (records[u.id] ? records[u.id].status : "new"));

      if (statuses.some((s) => s === "weak")) {
        map.set(page, "weak");
      } else if (statuses.some((s) => s === "learning")) {
        map.set(page, "learning");
      } else if (statuses.every((s) => s === "memorized")) {
        map.set(page, "memorized");
      } else {
        map.set(page, "new");
      }
    }
    return map;
  }, [units, records]);

  // Filtered pages
  const pagesToDisplay = useMemo(() => {
    const list: number[] = [];
    for (let p = 1; p <= TOTAL_MUSHAF_PAGES; p++) {
      if (selectedJuz !== null) {
        const jMeta = JUZS_META[selectedJuz - 1];
        const nextJ = JUZS_META[selectedJuz];
        const endP = nextJ ? nextJ.start_page - 1 : 604;
        if (p < jMeta.start_page || p > endP) continue;
      }

      const st = pageStatusMap.get(p) || "new";
      if (filter === "all" || filter === st) {
        list.push(p);
      }
    }
    return list;
  }, [selectedJuz, filter, pageStatusMap]);

  const percentComplete = stats
    ? Math.round((stats.pagesMemorized / TOTAL_MUSHAF_PAGES) * 100)
    : 0;

  const kpiItems: KpiQuadItem[] = [
    {
      label: "Pages Memorized",
      value: stats?.pagesMemorized ?? 0,
      subValue: "/ 604",
      delta: `${percentComplete}% of Mushaf`,
      tone: (stats?.pagesMemorized ?? 0) > 0 ? "positive" : "neutral",
      icon: BookOpen,
    },
    {
      label: "Juz Completed",
      value: stats?.juzCompleted ?? 0,
      subValue: "/ 30",
      delta: stats?.juzCompleted === 30 ? "Full Quran Hafiz" : `${30 - (stats?.juzCompleted ?? 0)} Juz remaining`,
      tone: (stats?.juzCompleted ?? 0) > 0 ? "positive" : "neutral",
      icon: Award,
    },
    {
      label: "Daily Streak",
      value: `${stats?.currentStreak ?? 0}d`,
      delta: `Best: ${stats?.bestStreak ?? 0} days`,
      tone: (stats?.currentStreak ?? 0) > 0 ? "positive" : "neutral",
      icon: Flame,
    },
    {
      label: "30-Day Consistency",
      value: `${stats?.consistencyLast30Days ?? 0}%`,
      delta: `${activityByDate.size} active dates`,
      tone: (stats?.consistencyLast30Days ?? 0) >= 50 ? "positive" : "neutral",
      icon: TrendingUp,
    },
  ];

  const remainingPages = Math.max(
    0,
    TOTAL_MUSHAF_PAGES -
      (stats?.pagesMemorized ?? 0) -
      (stats?.pagesLearning ?? 0) -
      (stats?.pagesWeak ?? 0),
  );

  return (
    <PlannerShell activeTab="progress" sabaqStartPage={plan?.startPoint.page || 1}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
          <div>
            <Link
              href="/planner"
              className="text-xs font-semibold text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
            >
              <ChevronLeft size={14} /> Back to Dashboard
            </Link>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-foreground mt-1">
              Memorization Analytics &amp; 604-Page Matrix
            </h1>
          </div>

          <Link
            href="/planner/settings"
            className="self-start sm:self-auto text-xs font-semibold px-3.5 py-2 rounded-xl border border-border bg-card hover:border-primary/40 text-foreground transition-colors"
          >
            Pace &amp; Settings
          </Link>
        </div>

        {/* Analytics Row 1: 2x2 KPI Summary + 28-Day Study Heatmap */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <KpiQuadCard
            title="Hifz Milestones"
            items={kpiItems}
            className="lg:col-span-5"
          />

          <ActivityHeatmapCard
            title="28-Day Study Consistency"
            subtitle="Each cell tracks your daily Sabaq, Sabqi, and Manzil sessions."
            cells={heatmapCells}
            columns={7}
            className="lg:col-span-7"
          />
        </div>

        {/* Analytics Row 2: Daily Trend Curve + Mushaf Breakdown Donut */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <PaceTrendChartCard
            title="Daily Study Sessions"
            subtitle="Completed reviews and new lessons per day vs a 2-session daily rhythm."
            points={trendPoints}
            unitLabel="sessions"
            tabs={[
              { id: "14d", label: "14 Days" },
              { id: "30d", label: "30 Days" },
            ]}
            activeTab={trendRange}
            onTabChange={setTrendRange}
            emptyHint="Mark Sabaq or rate Sabqi/Manzil portions on the Dashboard to build your revision history curve."
            className="lg:col-span-7"
          />

          <DonutBreakdownCard
            title="604-Page Mushaf Breakdown"
            subtitle="Proportion of the Quran memorized, active in Sabqi, or queued"
            centerValue={`${percentComplete}%`}
            centerLabel={`${stats?.pagesMemorized ?? 0} / 604 pages`}
            segments={[
              {
                id: "memorized",
                label: "Memorized",
                value: stats?.pagesMemorized ?? 0,
                displayValue: `${stats?.pagesMemorized ?? 0}p`,
                dotClass: "bg-primary",
                strokeClass: "text-primary",
                icon: Award,
              },
              {
                id: "learning",
                label: "Learning (Sabqi)",
                value: stats?.pagesLearning ?? 0,
                displayValue: `${stats?.pagesLearning ?? 0}p`,
                dotClass: "bg-sky-500",
                strokeClass: "text-sky-500",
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
              {
                id: "remaining",
                label: "Not Started",
                value: remainingPages,
                displayValue: `${remainingPages}p`,
                dotClass: "bg-muted-foreground/40",
                strokeClass: "text-muted/80",
                icon: BookOpen,
              },
            ]}
            className="lg:col-span-5"
          />
        </div>

        {/* Pace Forecast Card */}
        {plan && (
          <div className="p-4 sm:p-5 rounded-2xl border border-primary/30 bg-primary/5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-primary/10 text-primary shrink-0">
                  <Clock size={20} aria-hidden="true" />
                </div>
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-primary">
                    Pace Forecast
                  </span>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Based on {plan.dailyLessonSize || 7} lines/day · {plan.studyDays.length || 7}{" "}
                    study days/week
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-border/80 bg-card/80 px-3.5 py-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Calendar size={12} className="text-primary" aria-hidden="true" />
                  <span>Plan Started</span>
                </div>
                <p className="mt-1 text-sm font-bold text-foreground tabular-nums">
                  {formatPlanDate(stats?.planStartDate ?? plan.createdAt)}
                </p>
              </div>

              <div className="rounded-xl border border-border/80 bg-card/80 px-3.5 py-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Est. Hifz Finish
                </div>
                <p className="mt-1 text-sm font-bold text-primary tabular-nums">
                  {stats?.estimatedCompletionDate
                    ? formatPlanDate(stats.estimatedCompletionDate)
                    : "All 604 Pages Memorized"}
                </p>
              </div>

              <div className="rounded-xl border border-border/80 bg-card/80 px-3.5 py-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Muraja&apos;ah Cycle Ends
                </div>
                <p className="mt-1 text-sm font-bold text-foreground tabular-nums">
                  {formatPlanDate(stats?.currentCycleEndDate)}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {plan.manzilCycleDays || 30}-day Manzil cycle
                </p>
              </div>
            </div>
          </div>
        )}

        {/* 604-Page Grid Section */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-foreground">
                604-Page Madani Mushaf Grid
              </h2>
              <p className="text-xs text-muted-foreground">
                Tap any page to open it directly in the Mushaf reader with tajweed and translations.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-primary" />
                <span className="text-muted-foreground">Memorized</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-sky-500" />
                <span className="text-muted-foreground">Learning</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-amber-500" />
                <span className="text-muted-foreground">Weak</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs border border-border bg-card" />
                <span className="text-muted-foreground">Not Started</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1 p-1 rounded-xl border border-border bg-card text-xs overflow-x-auto max-w-full">
              {(["all", "memorized", "learning", "weak", "new"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`px-2.5 py-1 rounded-lg capitalize font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    filter === f
                      ? "bg-primary text-primary-foreground font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {f === "new" ? "Not Started" : f}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="progress-juz-filter" className="text-xs text-muted-foreground">
                Juz:
              </label>
              <select
                id="progress-juz-filter"
                value={selectedJuz === null ? "" : selectedJuz}
                onChange={(e) =>
                  setSelectedJuz(e.target.value === "" ? null : Number(e.target.value))
                }
                className="text-xs rounded-lg border border-border bg-card px-2.5 py-1.5 text-foreground font-medium"
              >
                <option value="">All 30 Juz</option>
                {JUZS_META.map((j) => (
                  <option key={j.juz_number} value={j.juz_number}>
                    Juz {j.juz_number} (p. {j.start_page})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-border bg-card">
            <div className="grid grid-cols-10 sm:grid-cols-15 md:grid-cols-20 gap-1.5 max-h-[460px] overflow-y-auto p-1">
              {pagesToDisplay.map((page) => {
                const st = pageStatusMap.get(page) || "new";

                let colorClass =
                  "bg-muted/40 border-border/80 text-muted-foreground hover:border-foreground/40";
                if (st === "memorized") {
                  colorClass =
                    "bg-primary text-primary-foreground border-primary hover:opacity-90 shadow-2xs";
                } else if (st === "learning") {
                  colorClass =
                    "bg-sky-500 text-white border-sky-500 hover:bg-sky-600 shadow-2xs";
                } else if (st === "weak") {
                  colorClass =
                    "bg-amber-500 text-white border-amber-500 hover:bg-amber-600 shadow-2xs";
                }

                return (
                  <Link
                    key={page}
                    href={`/mushaf/${page}`}
                    title={`Page ${page} · ${st}`}
                    className={`flex items-center justify-center h-8 rounded-md border text-[11px] font-mono font-bold transition-transform hover:scale-105 ${colorClass}`}
                  >
                    {page}
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </PlannerShell>
  );
}
