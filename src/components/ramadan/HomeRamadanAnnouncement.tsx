"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, BookOpen, Calendar, Moon, Share2, X } from "lucide-react";
import { EditorialEyebrow } from "@/components/ui/EditorialPrimitives";
import { REDESIGN_PHOTOS } from "@/components/illustrations/RedesignMedia";
import {
  getRamadanState,
  loadRamadanSettings,
  type RamadanState,
} from "@/lib/ramadan/dates";

const DISMISS_KEY = "qcs-ramadan-launch-strip-v1";

function useRamadanSummary(): { mounted: boolean; state: RamadanState } {
  const [mounted, setMounted] = useState(false);
  const [state, setState] = useState<RamadanState>(() => getRamadanState(new Date(), 0));

  useEffect(() => {
    setMounted(true);
    try {
      const { startOffsetDays } = loadRamadanSettings();
      setState(getRamadanState(new Date(), startOffsetDays));
    } catch {}
  }, []);

  return { mounted, state };
}

function formatCountdownLabel(state: RamadanState): string {
  if (state.phase === "during") {
    return `Ramadan Day ${state.dayOfRamadan ?? 1} of 30`;
  }
  if (state.phase === "after") {
    return `Ramadan Hub · ${state.hijriYear} AH`;
  }
  if (state.daysUntilRamadan === 1) {
    return `1 day to Ramadan ${state.hijriYear} AH`;
  }
  return `${state.daysUntilRamadan} days to Ramadan ${state.hijriYear} AH`;
}

export function HomeRamadanTopStrip() {
  const { mounted, state } = useRamadanSummary();
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(DISMISS_KEY) === "1") {
        setDismissed(true);
      }
    } catch {}
  }, []);

  if (dismissed) return null;

  const dismiss = () => {
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {}
    setDismissed(true);
  };

  return (
    <div
      role="region"
      aria-label="New Ramadan Hub announcement"
      className="sticky top-[68px] z-30 border-b border-[#2ebd6e]/25 bg-[#0f1936]/95 backdrop-blur-md text-white shadow-sm"
    >
      <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:px-8">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
          <span className="font-mono-meta inline-flex shrink-0 items-center gap-1 rounded-full bg-[#2ebd6e] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#0c1329]">
            <Moon size={10} aria-hidden="true" />
            New
          </span>
          <span className="truncate font-semibold text-white">
            Ramadan Hub is live{mounted ? ` (${formatCountdownLabel(state)})` : ""}
          </span>
          <span className="hidden md:inline text-[#9aa6c4]">
            — Plan with the Khatam Quran Planner, live Suhoor &amp; Iftar countdown, reminders, and shareable cards.
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/ramadan"
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[#2ebd6e]/40 bg-[#2ebd6e]/15 px-3 py-1 text-[11px] font-bold text-[#4cd68a] transition-colors hover:bg-[#2ebd6e] hover:text-[#0c1329]"
          >
            <span>Explore Ramadan</span>
            <ArrowRight size={12} aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss Ramadan announcement"
            className="grid size-6 place-items-center rounded-full text-[#9aa6c4] transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X size={13} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function HomeRamadanFeatureCard() {
  const { mounted, state } = useRamadanSummary();
  const countdownText = mounted ? formatCountdownLabel(state) : `Ramadan ${state.hijriYear} AH`;

  const quickLinks = [
    {
      label: "Countdown & Share Cards",
      href: "/ramadan",
      icon: Share2,
    },
    {
      label: "Khatam Quran Planner",
      href: "/ramadan/khatam",
      icon: BookOpen,
    },
    {
      label: "Daily Tracker & Reminders",
      href: "/ramadan/tracker",
      icon: Bell,
    },
    {
      label: "Ramadan Supplications",
      href: "/adhkar/ramadan",
      icon: Calendar,
    },
  ];

  return (
    <section
      aria-label="Ramadan Hub launch spotlight"
      className="editorial-arrive relative overflow-hidden rounded-2xl border border-[#263662] bg-[#0c1329] text-white shadow-xl"
    >
      <img
        src={REDESIGN_PHOTOS.ramadanLanterns}
        alt="Handcrafted brass Ramadan lanterns glowing beneath an archway"
        loading="lazy"
        decoding="async"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-28"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0c1329]/95 via-[#0c1329]/88 to-[#0c1329]/65" />

      <div className="relative z-10 grid items-center gap-6 p-5 sm:p-7 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2.5">
            <EditorialEyebrow darkSurface>NEW • RAMADAN HUB</EditorialEyebrow>
            <span className="font-mono-meta inline-flex items-center gap-1.5 rounded-full border border-[#2ebd6e]/40 bg-[#2ebd6e]/15 px-3 py-0.5 text-[11px] font-bold text-[#4cd68a]">
              <Moon size={12} aria-hidden="true" />
              {countdownText}
            </span>
          </div>

          <h2 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
            Prepare for Ramadan with the Khatam Quran Planner, Countdown &amp; Adhkar
          </h2>
          <p className="max-w-2xl text-xs leading-relaxed text-[#9aa6c4] sm:text-sm">
            See the live countdown to Ramadan, generate shareable cards &amp; calendar alerts, pace your 1x–3x Quran Khatam goal, turn on daily email &amp; in-app reminders, and keep authentic Suhoor, Iftar, and Laylat al-Qadr supplications in one calm hub.
          </p>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:col-span-5">
          {quickLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="group flex items-center justify-between gap-2.5 rounded-xl border border-[#263662] bg-[#141e3d]/85 px-3.5 py-2.5 text-xs font-bold text-white backdrop-blur-xs transition-all hover:border-[#2ebd6e] hover:bg-[#141e3d]"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Icon size={14} className="shrink-0 text-[#4cd68a]" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                <ArrowRight
                  size={13}
                  className="shrink-0 text-[#9aa6c4] transition-transform group-hover:translate-x-0.5 group-hover:text-[#4cd68a]"
                  aria-hidden="true"
                />
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
