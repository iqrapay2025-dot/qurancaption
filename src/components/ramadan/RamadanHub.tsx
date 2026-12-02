"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  Compass,
  Flame,
  HardDrive,
  Moon,
  Share2,
  TrendingUp,
  Video,
} from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SocialLinks } from "@/components/SocialLinks";
import { EditorialEyebrow } from "@/components/ui/EditorialPrimitives";
import { REDESIGN_PHOTOS } from "@/components/illustrations/RedesignMedia";
import { buildEditorLink } from "@/lib/editor-link";
import {
  getRamadanState,
  loadRamadanSettings,
  saveRamadanSettings,
  type RamadanOffset,
} from "@/lib/ramadan/dates";
import {
  buildKhatamSchedule,
  computeKhatamStats,
  loadKhatamStore,
  type KhatamStore,
} from "@/lib/ramadan/khatam";
import {
  computeTrackerStats,
  loadTrackerStore,
  type RamadanTrackerStore,
} from "@/lib/ramadan/tracker";
import type { RamadanOgTemplate } from "@/lib/ramadan/og-params";
import {
  ActivityHeatmapCard,
  CoachGuidanceBanner,
  DonutBreakdownCard,
  KpiQuadCard,
  PaceTrendChartCard,
  RamadanCalendarRailCard,
  type HeatmapCell,
  type KpiQuadItem,
  type RamadanCalendarDayItem,
  type TrendPoint,
} from "@/components/dashboard/AnalyticsPrimitives";
import { CountdownCard } from "./CountdownCard";
import { KhatamSummaryCard } from "./KhatamSummaryCard";
import { LastTenNightsCard } from "./LastTenNightsCard";
import { RamadanReminderBanner } from "./RamadanReminderBanner";
import { RamadanSettingsSheet } from "./RamadanSettingsSheet";
import { ShareRamadanModal } from "./ShareRamadanModal";
import { SuhoorIftarCard } from "./SuhoorIftarCard";
import { TodayChecklistCard } from "./TodayChecklistCard";
import { getAdhkarByCategory } from "@/lib/adhkar/data";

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

const EMPTY_TRACKER: RamadanTrackerStore = {
  version: 1,
  days: {},
  lastTenNights: {},
  qadaAdjustment: 0,
  updatedAt: "",
};

const EMPTY_KHATAM: KhatamStore = {
  version: 1,
  plan: null,
  completedDays: [],
  completedChunks: {},
  updatedAt: "",
};

export function RamadanHub() {
  const [mounted, setMounted] = useState(false);
  const [offset, setOffset] = useState<RamadanOffset>(0);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareTemplate, setShareTemplate] = useState<RamadanOgTemplate>("greeting");
  const [shareDuaId, setShareDuaId] = useState<string>("ramadan-1");
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [reminderRefreshKey, setReminderRefreshKey] = useState(0);

  const [trackerStore, setTrackerStore] = useState<RamadanTrackerStore>(EMPTY_TRACKER);
  const [khatamStore, setKhatamStore] = useState<KhatamStore>(EMPTY_KHATAM);
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [trendRange, setTrendRange] = useState<string>("all");

  const openShareModal = (tpl: RamadanOgTemplate, duaId = "ramadan-1") => {
    setShareTemplate(tpl);
    setShareDuaId(duaId);
    setShareOpen(true);
  };

  useEffect(() => {
    const settings = loadRamadanSettings();
    const loadedTracker = loadTrackerStore();
    const loadedKhatam = loadKhatamStore();
    const currentState = getRamadanState(new Date(), settings.startOffsetDays);

    setOffset(settings.startOffsetDays);
    setTrackerStore(loadedTracker);
    setKhatamStore(loadedKhatam);
    setSelectedDay(
      currentState.phase === "during" && currentState.dayOfRamadan
        ? currentState.dayOfRamadan
        : 1,
    );
    setMounted(true);
  }, []);

  const state = useMemo(() => getRamadanState(new Date(), offset), [offset]);
  const dayOfRamadan = state.phase === "during" ? state.dayOfRamadan : null;

  const handleOffsetChange = (nextOffset: RamadanOffset) => {
    const updated = saveRamadanSettings({ startOffsetDays: nextOffset });
    setOffset(updated.startOffsetDays);
  };

  const khatamSchedule = useMemo(() => {
    if (!khatamStore.plan) return [];
    return buildKhatamSchedule(khatamStore.plan, khatamStore);
  }, [khatamStore]);

  const khatamStats = useMemo(() => {
    if (!khatamStore.plan) return null;
    return computeKhatamStats(khatamStore.plan, khatamStore, dayOfRamadan);
  }, [khatamStore, dayOfRamadan]);

  const trackerStats = useMemo(
    () => computeTrackerStats(trackerStore, dayOfRamadan),
    [trackerStore, dayOfRamadan],
  );

  // Combine Tracker + Khatam data across all 30 Ramadan days for heatmap, calendar rail, and trend chart
  const ramadanDaysAnalytics = useMemo(() => {
    const schedMap = new Map(khatamSchedule.map((item) => [item.day, item]));
    const rows: Array<{
      day: number;
      fasted: "yes" | "no" | "excused" | null;
      habitsDone: number;
      pagesRead: number;
      targetPages: number;
      khatamCompleted: boolean;
      level: 0 | 1 | 2 | 3 | 4;
      detail: string;
    }> = [];

    for (let day = 1; day <= 30; day++) {
      const log = trackerStore.days[String(day)];
      const kDay = schedMap.get(day);
      const habitsDone =
        (log?.suhoor ? 1 : 0) +
        (log?.taraweeh ? 1 : 0) +
        (log?.sadaqah ? 1 : 0) +
        (log?.adhkarDone ? 1 : 0);

      const khatamPagesDone = kDay
        ? kDay.completed
          ? kDay.pageCount
          : (kDay.chunks?.filter((c) => c.completed).reduce((s, c) => s + c.pageCount, 0) ?? 0)
        : 0;

      const pagesRead = Math.max(log?.pagesRead ?? 0, khatamPagesDone);
      const targetPages = kDay?.pageCount ?? 20;

      // Worship score (0..6) -> mapped to 0..4 emerald intensity
      let score = 0;
      if (log?.fasted === "yes") score += 2;
      else if (log?.fasted === "excused") score += 1;
      score += habitsDone;
      if (pagesRead > 0 || kDay?.completed) score += 1;

      const level: 0 | 1 | 2 | 3 | 4 =
        score === 0 ? 0 : score === 1 ? 1 : score <= 3 ? 2 : score <= 5 ? 3 : 4;

      const fastLabel =
        log?.fasted === "yes"
          ? "Fasted"
          : log?.fasted === "excused"
            ? "Excused"
            : log?.fasted === "no"
              ? "Missed"
              : kDay?.completed
                ? "Khatam done"
                : "Not logged";

      const detail = `Day ${day} · ${fastLabel} · ${pagesRead}p Quran · ${habitsDone}/4 habits`;
      rows.push({
        day,
        fasted: log?.fasted ?? null,
        habitsDone,
        pagesRead,
        targetPages,
        khatamCompleted: Boolean(kDay?.completed),
        level,
        detail,
      });
    }
    return rows;
  }, [trackerStore.days, khatamSchedule]);

  const heatmapCells: HeatmapCell[] = useMemo(
    () =>
      ramadanDaysAnalytics.map((r) => ({
        id: r.day,
        label: String(r.day),
        level: r.level,
        detail: r.detail,
        isToday: dayOfRamadan === r.day,
        isSpecial: r.day >= 21 && r.day % 2 === 1,
      })),
    [ramadanDaysAnalytics, dayOfRamadan],
  );

  const calendarDays: RamadanCalendarDayItem[] = useMemo(
    () =>
      ramadanDaysAnalytics.map((r) => ({
        day: r.day,
        fasted: r.fasted,
        pagesRead: r.pagesRead,
        habitsDone: r.habitsDone,
        khatamCompleted: r.khatamCompleted,
      })),
    [ramadanDaysAnalytics],
  );

  const filteredTrendPoints: TrendPoint[] = useMemo(() => {
    const slice =
      trendRange === "d1-10"
        ? ramadanDaysAnalytics.slice(0, 10)
        : trendRange === "d11-20"
          ? ramadanDaysAnalytics.slice(10, 20)
          : trendRange === "d21-30"
            ? ramadanDaysAnalytics.slice(20, 30)
            : ramadanDaysAnalytics;

    return slice.map((r) => ({
      label: `Ramadan Day ${r.day}`,
      shortLabel: `D${r.day}`,
      value: r.pagesRead,
      target: r.targetPages,
    }));
  }, [ramadanDaysAnalytics, trendRange]);

  const kpiItems: KpiQuadItem[] = useMemo(() => {
    const todayLog = dayOfRamadan ? trackerStore.days[String(dayOfRamadan)] : undefined;
    const todayHabits =
      (todayLog?.suhoor ? 1 : 0) +
      (todayLog?.taraweeh ? 1 : 0) +
      (todayLog?.sadaqah ? 1 : 0) +
      (todayLog?.adhkarDone ? 1 : 0);
    const todayPct = Math.round((todayHabits / 4) * 100);

    const pagesCount = khatamStats ? khatamStats.pagesCompleted : trackerStats.totalPagesRead;
    const khatamDelta = khatamStats
      ? khatamStats.status === "behind"
        ? `${Math.abs(khatamStats.deltaPages)}p behind pace`
        : khatamStats.status === "ahead"
          ? `+${khatamStats.deltaPages}p ahead of pace`
          : `${khatamStats.percentComplete}% complete`
      : trackerStats.totalPagesRead > 0
        ? "Logged in Tracker"
        : "No Khatam plan yet";

    const khatamTone: KpiQuadItem["tone"] = khatamStats
      ? khatamStats.status === "behind"
        ? "attention"
        : "positive"
      : "neutral";

    return [
      {
        label: "Fasts Completed",
        value: mounted ? trackerStats.fastsCompleted : 0,
        subValue: "/ 30",
        delta:
          trackerStats.qadaOwed > 0
            ? `${trackerStats.qadaOwed} qada tracked`
            : dayOfRamadan
              ? `Day ${dayOfRamadan} of 30`
              : "Ready for Ramadan",
        tone: trackerStats.fastsCompleted > 0 ? "positive" : "neutral",
        icon: Moon,
      },
      {
        label: "Quran Pages",
        value: mounted ? pagesCount.toLocaleString() : 0,
        subValue: khatamStats ? `/ ${khatamStats.totalPages}` : "pages",
        delta: mounted ? khatamDelta : "Loading…",
        tone: khatamTone,
        icon: BookOpen,
      },
      {
        label: "Fasting Streak",
        value: mounted ? `${trackerStats.currentStreak}d` : "0d",
        delta: mounted ? `Best: ${trackerStats.bestStreak} days` : "Best: 0d",
        tone: trackerStats.currentStreak > 0 ? "positive" : "neutral",
        icon: Flame,
      },
      {
        label: dayOfRamadan ? "Today's Worship" : "Khatam Days",
        value: mounted
          ? dayOfRamadan
            ? `${todayPct}%`
            : `${khatamStats?.daysCompleted ?? 0}`
          : "0",
        subValue: dayOfRamadan ? undefined : "/ 30",
        delta: dayOfRamadan
          ? `${todayHabits}/4 daily habits`
          : khatamStats
            ? `${khatamStats.percentComplete}% scheduled`
            : "Set daily pages",
        tone:
          (dayOfRamadan && todayHabits > 0) || (khatamStats?.daysCompleted ?? 0) > 0
            ? "positive"
            : "neutral",
        icon: CheckCircle2,
      },
    ];
  }, [mounted, trackerStats, khatamStats, dayOfRamadan, trackerStore.days]);

  const khatamDonut = useMemo(() => {
    const total = khatamStats?.totalPages ?? 604;
    const read = khatamStats ? khatamStats.pagesCompleted : trackerStats.totalPagesRead;
    const remaining = Math.max(0, total - read);
    const pct = total > 0 ? Math.min(100, Math.round((read / total) * 100)) : 0;
    const dailyGoal = khatamStats?.catchUpPagesPerDay ?? Math.ceil(604 / 30);

    return {
      centerValue: `${pct}%`,
      centerLabel: `${read.toLocaleString()} / ${total.toLocaleString()}p`,
      segments: [
        {
          id: "read",
          label: "Pages Completed",
          value: read,
          displayValue: `${read.toLocaleString()}p`,
          dotClass: "bg-primary",
          strokeClass: "text-primary",
          icon: BookOpen,
        },
        {
          id: "remaining",
          label: "Pages Remaining",
          value: remaining,
          displayValue: `${remaining.toLocaleString()}p`,
          dotClass: "bg-[#1a2547] dark:bg-slate-400",
          strokeClass: "text-[#1a2547] dark:text-slate-500",
          icon: Award,
        },
        {
          id: "pace",
          label: khatamStats ? "Recommended Pace" : "Standard 30d Pace",
          value: 0,
          displayValue: `${dailyGoal} p/day`,
          dotClass: "bg-amber-500",
          strokeClass: "text-amber-500",
          icon: TrendingUp,
        },
      ],
    };
  }, [khatamStats, trackerStats.totalPagesRead]);

  const nextMushafFocus = useMemo(() => {
    if (khatamSchedule.length === 0) return null;
    const todayMatch =
      dayOfRamadan !== null ? khatamSchedule.find((d) => d.day === dayOfRamadan) : undefined;
    return todayMatch ?? khatamSchedule.find((d) => !d.completed) ?? khatamSchedule[0];
  }, [khatamSchedule, dayOfRamadan]);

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

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-6 sm:py-8">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT / MAIN BENTO WORKSPACE (8 COLS) */}
          <div className="xl:col-span-8 space-y-6 min-w-0">
            {/* Rounded Architectural Hero Banner */}
            <header className="editorial-arrive relative overflow-hidden rounded-2xl border border-[#263662] bg-[#0c1329] p-5 sm:p-7 text-white shadow-xl flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
              <img
                src={REDESIGN_PHOTOS.ramadanLanterns}
                alt="Ramadan lanterns glowing beneath an archway"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0c1329]/95 via-[#0c1329]/82 to-[#0c1329]/55" />

              <div className="relative z-10 space-y-2.5">
                <EditorialEyebrow darkSurface>RAMADAN ANALYTICS &amp; COMPANION</EditorialEyebrow>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#9aa6c4]">
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#263662] bg-[#141e3d] px-2.5 py-0.5 font-medium text-[#eef2fb]">
                    <Moon size={12} className="text-[#4cd68a]" aria-hidden="true" />
                    <span>{mounted ? state.hijriDate.formatted : "Hijri Calendar"}</span>
                  </span>
                  {state.phase === "during" && state.isLastTenNights && (
                    <span className="inline-flex items-center rounded-full bg-[#2ebd6e]/20 px-2.5 py-0.5 font-semibold text-[#4cd68a]">
                      Last 10 Nights{state.isOddNightOfLastTen ? " · Odd Night" : ""}
                    </span>
                  )}
                </div>

                <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                  {headline}
                </h1>
                <p className="text-xs sm:text-sm text-[#9aa6c4] max-w-xl">
                  Track daily worship, monitor your Khatam pace, check Suhoor &amp; Iftar countdowns,
                  and share Ramadan cards—privately on your device.
                </p>

                <div className="pt-1 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openShareModal(state.phase === "during" ? "day" : "greeting")}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#263662] bg-[#141e3d] px-3.5 py-1.5 min-h-[38px] text-xs font-semibold text-white hover:border-[#2ebd6e] hover:text-[#4cd68a] transition-colors cursor-pointer"
                  >
                    <Share2 size={13} aria-hidden="true" />
                    <span>Share Ramadan Card</span>
                  </button>
                  <Link
                    href={buildEditorLink({ surah: 2, from: 183, to: 185 })}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#2ebd6e] text-[#0c1329] px-4 py-1.5 min-h-[38px] text-xs font-extrabold hover:bg-[#4cd68a] transition-colors"
                  >
                    <Video size={13} aria-hidden="true" />
                    <span>Make Ramadan video</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setRemindersOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#263662] bg-[#141e3d] px-3.5 py-1.5 min-h-[38px] text-xs font-semibold text-white hover:border-[#2ebd6e] hover:text-[#4cd68a] transition-colors cursor-pointer"
                  >
                    <Bell size={13} aria-hidden="true" />
                    <span>Reminders</span>
                  </button>
                </div>
              </div>

              <div className="relative z-10 rounded-xl border border-[#263662] bg-[#141e3d]/85 backdrop-blur-sm p-3.5 space-y-1.5 shrink-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9aa6c4]">
                  Moon-sighting offset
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
                            ? "bg-[#2ebd6e] text-[#0c1329]"
                            : "border border-[#263662] bg-[#0c1329]/70 text-[#eef2fb] hover:border-[#2ebd6e]"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[#9aa6c4] max-w-[220px] leading-snug">
                  Match NSCIA or your local moonsighting announcement.
                </p>
              </div>
            </header>

            {/* In-App Ramadan Reminder Banner */}
            <RamadanReminderBanner
              onOpenSettings={() => setRemindersOpen(true)}
              refreshKey={reminderRefreshKey}
            />

            {/* Contextual Shortfall / Onboarding Guidance */}
            {mounted && khatamStats && khatamStats.status === "behind" && khatamStats.pagesRemaining > 0 && (
              <CoachGuidanceBanner
                tone="amber"
                title="Gentle Catch-Up Plan"
                description={`You are ${Math.abs(khatamStats.deltaPages)} pages behind pace. Read ${khatamStats.catchUpPagesPerDay} pages/day (${Math.max(1, Math.ceil(khatamStats.catchUpPagesPerDay / 5))} pages per Salah) over the remaining ${khatamStats.remainingDaysFromToday} days to finish by Day ${khatamStore.plan?.targetEndDay ?? 30}.`}
                actions={
                  <Link
                    href={nextMushafFocus ? `/mushaf/${nextMushafFocus.mushafStartPage}` : "/ramadan/khatam"}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 text-white px-3.5 py-2 text-xs font-bold hover:opacity-95 transition-opacity"
                  >
                    <BookOpen size={13} aria-hidden="true" />
                    <span>Resume Reading</span>
                  </Link>
                }
              />
            )}

            {mounted && !khatamStore.plan && (
              <CoachGuidanceBanner
                tone="emerald"
                title="Start Your Ramadan Khatam"
                description="Schedule 1, 2, or 3 Quran completions either by day or split gently across the 5 daily prayers (~4 pages per Salah)."
                actions={
                  <Link
                    href="/ramadan/khatam"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-foreground px-3.5 py-2 text-xs font-bold hover:opacity-95 transition-opacity"
                  >
                    <span>Build Khatam Plan</span>
                    <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                }
              />
            )}

            {/* Analytics Row 1: 2x2 KPI Summary + 30-Day Worship Intensity Heatmap */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <KpiQuadCard
                title="Ramadan Overview"
                items={kpiItems}
                className="lg:col-span-5"
              />

              <ActivityHeatmapCard
                title="30-Day Worship Consistency"
                subtitle="Tap any day to inspect fasting, Quran reading, and daily habits. Dots mark Odd Nights."
                cells={heatmapCells}
                columns={10}
                selectedId={selectedDay}
                onSelectCell={(id) => setSelectedDay(Number(id))}
                footerAction={
                  <Link
                    href="/ramadan/tracker"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    <span>Open 30-Day Log</span>
                    <ArrowRight size={12} aria-hidden="true" />
                  </Link>
                }
                className="lg:col-span-7"
              />
            </div>

            {/* Analytics Row 2: Daily Quran Trend + Khatam Completion Donut */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <PaceTrendChartCard
                title="Daily Quran Pages vs Goal"
                subtitle="Solid line shows pages read; dashed line tracks your daily target."
                points={filteredTrendPoints}
                unitLabel="pages"
                tabs={[
                  { id: "d1-10", label: "Days 1–10" },
                  { id: "d11-20", label: "Days 11–20" },
                  { id: "d21-30", label: "Days 21–30" },
                  { id: "all", label: "All 30d" },
                ]}
                activeTab={trendRange}
                onTabChange={setTrendRange}
                actionHref="/ramadan/khatam"
                actionLabel="Khatam Schedule"
                emptyHint="Log daily pages in your Tracker or check off Khatam portions to plot your live curve against the dashed 20-page/day benchmark."
                className="lg:col-span-7"
              />

              <DonutBreakdownCard
                title="Khatam Completion"
                subtitle={
                  khatamStore.plan
                    ? `${khatamStore.plan.khatams} Khatam goal · Target Day ${khatamStore.plan.targetEndDay}`
                    : "Standard 604-page Mushaf target"
                }
                centerValue={mounted ? khatamDonut.centerValue : "0%"}
                centerLabel={mounted ? khatamDonut.centerLabel : "0 / 604p"}
                segments={khatamDonut.segments}
                footer={
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={
                        nextMushafFocus
                          ? `/mushaf/${nextMushafFocus.mushafStartPage}`
                          : "/mushaf"
                      }
                      className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
                    >
                      <BookOpen size={12} aria-hidden="true" />
                      <span>
                        {nextMushafFocus
                          ? `Read p. ${nextMushafFocus.mushafStartPage}`
                          : "Open Mushaf"}
                      </span>
                    </Link>
                    <Link
                      href="/ramadan/khatam"
                      className="text-xs font-semibold text-foreground hover:text-primary transition-colors inline-flex items-center gap-1"
                    >
                      <span>Planner</span>
                      <ArrowRight size={12} aria-hidden="true" />
                    </Link>
                  </div>
                }
                className="lg:col-span-5"
              />
            </div>

            {/* Automatic Last 10 Nights Mode (Active Nights 21-30) */}
            <LastTenNightsCard dayOfRamadan={dayOfRamadan} />

            {/* Today's Highlights: Suhoor & Iftar + Quick Checklist + Khatam Summary */}
            <SuhoorIftarCard />

            <TodayChecklistCard
              dayOfRamadan={dayOfRamadan}
              expectedStartDate={state.expectedStartDate}
              onStoreChange={setTrackerStore}
            />

            <KhatamSummaryCard dayOfRamadan={dayOfRamadan} />
          </div>

          {/* RIGHT COMPANION RAIL (4 COLS) */}
          <aside className="xl:col-span-4 space-y-5 min-w-0">
            <RamadanCalendarRailCard
              hijriYear={state.hijriYear}
              currentRamadanDay={dayOfRamadan}
              selectedDay={selectedDay}
              onSelectDay={setSelectedDay}
              days={calendarDays}
            />

            <CountdownCard
              state={state}
              onOpenReminders={() => setRemindersOpen(true)}
              compact
            />

            {/* Ramadan Du'as & Adhkar Card */}
            <section
              aria-labelledby="ramadan-adhkar-card-heading"
              className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4"
            >
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gold">
                  Supplications · {getAdhkarByCategory("ramadan").length} Authentic Items
                </p>
                <h2
                  id="ramadan-adhkar-card-heading"
                  className="font-display text-base sm:text-lg font-bold text-foreground"
                >
                  Ramadan Du&apos;as &amp; Etiquette
                </h2>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Breaking the fast, Laylat al-Qadr, Suhoor blessing, and Prophetic reminders with verified sources.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => openShareModal("dua", "ramadan-1")}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3.5 py-2.5 min-h-[42px] text-xs font-semibold text-foreground hover:border-primary/40 hover:text-primary transition-colors cursor-pointer"
                >
                  <Share2 size={14} aria-hidden="true" />
                  <span>Share Du&apos;a Card</span>
                </button>
                <Link
                  href="/adhkar/ramadan"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary text-primary-foreground px-4 py-2.5 min-h-[42px] text-xs font-bold hover:opacity-95 transition-opacity"
                >
                  <span>Open Ramadan Adhkar</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
            </section>

            {/* Quick Companion Tools */}
            <section
              aria-labelledby="ramadan-today-links-heading"
              className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="ramadan-today-links-heading"
                  className="font-display text-base font-bold tracking-tight text-foreground"
                >
                  Today in Ramadan
                </h2>
                <Link
                  href="/today"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  <span>Routine</span>
                  <ArrowRight size={12} aria-hidden="true" />
                </Link>
              </div>

              <div className="space-y-2">
                {TODAY_LINKS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="group rounded-xl border border-border/80 bg-background/60 p-3 transition-colors hover:border-primary/40 hover:bg-muted/40 flex items-center gap-3"
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                      <item.icon size={15} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-foreground group-hover:text-primary transition-colors">
                        {item.title}
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {item.body}
                      </p>
                    </div>
                    <ArrowRight
                      size={13}
                      className="text-muted-foreground group-hover:text-primary transition-colors shrink-0"
                      aria-hidden="true"
                    />
                  </Link>
                ))}
              </div>
            </section>
          </aside>
        </div>
      </main>

      <ShareRamadanModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        initialTemplate={shareTemplate}
        initialDay={dayOfRamadan ?? 1}
        initialDays={state.daysUntilRamadan}
        initialDuaId={shareDuaId}
      />

      <RamadanSettingsSheet
        isOpen={remindersOpen}
        onClose={() => setRemindersOpen(false)}
        onSaved={() => setReminderRefreshKey((k) => k + 1)}
      />

      <footer className="border-t border-border/60 bg-card/40 py-6 px-4 text-center text-xs text-muted-foreground">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>Aayah Studio · Ramadan</span>
          <SocialLinks variant="default" />
        </div>
      </footer>
    </div>
  );
}
