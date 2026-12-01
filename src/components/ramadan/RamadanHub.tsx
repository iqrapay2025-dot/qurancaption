"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, BookOpen, Calendar, Compass, HardDrive, Moon, Share2, Video } from "lucide-react";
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
import type { RamadanOgTemplate } from "@/lib/ramadan/og-params";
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

export function RamadanHub() {
  const [mounted, setMounted] = useState(false);
  const [offset, setOffset] = useState<RamadanOffset>(0);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareTemplate, setShareTemplate] = useState<RamadanOgTemplate>("greeting");
  const [shareDuaId, setShareDuaId] = useState<string>("ramadan-1");
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [reminderRefreshKey, setReminderRefreshKey] = useState(0);

  const openShareModal = (tpl: RamadanOgTemplate, duaId = "ramadan-1") => {
    setShareTemplate(tpl);
    setShareDuaId(duaId);
    setShareOpen(true);
  };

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
        <header className="editorial-arrive relative overflow-hidden rounded-2xl border border-[#263662] bg-[#0c1329] p-5 sm:p-7 text-white shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <img
            src={REDESIGN_PHOTOS.ramadanLanterns}
            alt="Ramadan lanterns glowing beneath an archway"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0c1329]/95 via-[#0c1329]/82 to-[#0c1329]/55" />

          <div className="relative z-10 space-y-2">
            <EditorialEyebrow darkSurface>RAMADAN COMPANION</EditorialEyebrow>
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
            <p className="text-xs sm:text-sm text-[#9aa6c4]">
              Suhoor &amp; Iftar countdowns, daily Quran links, and moon-sighting calendar adjustment.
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
                <span>Make a Ramadan video caption</span>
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
                        ? "bg-[#2ebd6e] text-[#0c1329]"
                        : "border border-[#263662] bg-[#0c1329]/70 text-[#eef2fb] hover:border-[#2ebd6e]"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[#9aa6c4] max-w-[230px] leading-snug">
              Adjust by -1 or +1 day to match NSCIA or your local moonsighting announcement.
            </p>
          </div>
        </header>

        {/* In-App Ramadan Reminder Banner */}
        <RamadanReminderBanner
          onOpenSettings={() => setRemindersOpen(true)}
          refreshKey={reminderRefreshKey}
        />

        {/* Countdown Card */}
        <CountdownCard state={state} onOpenReminders={() => setRemindersOpen(true)} />

        {/* Automatic Last 10 Nights Mode (Active from Night 21 at Maghrib through Day 30) */}
        <LastTenNightsCard
          dayOfRamadan={state.phase === "during" ? state.dayOfRamadan : null}
        />

        {/* Suhoor & Iftar Times */}
        <SuhoorIftarCard />

        {/* Compact Today's Worship Checklist */}
        <TodayChecklistCard
          dayOfRamadan={state.phase === "during" ? state.dayOfRamadan : null}
          expectedStartDate={state.expectedStartDate}
        />

        {/* Khatam Progress Summary */}
        <KhatamSummaryCard
          dayOfRamadan={state.phase === "during" ? state.dayOfRamadan : null}
        />

        {/* Ramadan Du'as & Adhkar */}
        <section
          aria-labelledby="ramadan-adhkar-card-heading"
          className="rounded-xl border border-border bg-card p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-gold">
              Supplications &amp; Adhkar · {getAdhkarByCategory("ramadan").length} Authentic Items
            </p>
            <h2
              id="ramadan-adhkar-card-heading"
              className="font-display text-lg font-bold text-foreground"
            >
              Ramadan Du&apos;as &amp; Prophetic Reminders
            </h2>
            <p className="text-xs text-muted-foreground">
              Breaking the fast, Laylat al-Qadr, Suhoor blessing, and fasting etiquette with sources.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openShareModal("dua", "ramadan-1")}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3.5 py-2.5 min-h-[44px] text-xs font-semibold text-foreground hover:border-primary/40 hover:text-primary transition-colors cursor-pointer"
            >
              <Share2 size={14} aria-hidden="true" />
              <span>Share Du&apos;a Card</span>
            </button>
            <Link
              href="/adhkar/ramadan"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-4 py-2.5 min-h-[44px] text-xs font-semibold text-foreground hover:border-primary/40 hover:text-primary transition-colors shrink-0"
            >
              <span>Open Ramadan Adhkar</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </section>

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

      <ShareRamadanModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        initialTemplate={shareTemplate}
        initialDay={state.phase === "during" && state.dayOfRamadan ? state.dayOfRamadan : 1}
        initialDays={state.daysUntilRamadan}
        initialDuaId={shareDuaId}
      />

      <RamadanSettingsSheet
        isOpen={remindersOpen}
        onClose={() => setRemindersOpen(false)}
        onSaved={() => setReminderRefreshKey((k) => k + 1)}
      />

      <footer className="border-t border-border/60 bg-card/40 py-6 px-4 text-center text-xs text-muted-foreground">
        <div className="mx-auto max-w-5xl flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>Aayah Studio · Ramadan</span>
          <SocialLinks variant="default" />
        </div>
      </footer>
    </div>
  );
}
