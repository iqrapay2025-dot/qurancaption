"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Moon, X } from "lucide-react";
import { getRamadanState, loadRamadanSettings } from "@/lib/ramadan/dates";
import { getTodayDateKey } from "@/lib/today/routine";

const DISMISS_STORAGE_KEY = "qcs-ramadan-banner-dismissed";

export function RamadanBanner() {
  const [visible, setVisible] = useState(false);
  const [headline, setHeadline] = useState("");
  const [subtext, setSubtext] = useState("");

  useEffect(() => {
    const todayKey = getTodayDateKey();
    try {
      if (window.localStorage.getItem(DISMISS_STORAGE_KEY) === todayKey) {
        return;
      }
    } catch {}

    const { startOffsetDays } = loadRamadanSettings();
    const state = getRamadanState(new Date(), startOffsetDays);
    if (!state.showSeasonalBanner) return;

    if (state.phase === "during") {
      setHeadline(`Ramadan Day ${state.dayOfRamadan} of 30`);
      setSubtext(
        state.isLastTenNights
          ? "Last 10 Nights — view tonight's Suhoor, Iftar, and Ramadan links."
          : "View today's Suhoor & Iftar countdown and daily Ramadan links."
      );
    } else if (state.phase === "after") {
      setHeadline("Eid Mubarak · Taqabbal Allahu minna wa minkum");
      setSubtext("Revisit your Ramadan Hub or carry your Quran habit into Shawwal.");
    } else {
      setHeadline(
        state.daysUntilRamadan === 1
          ? "Ramadan begins tomorrow"
          : `${state.daysUntilRamadan} days to Ramadan ${state.hijriYear} AH`
      );
      setSubtext("Check Suhoor & Iftar times and prepare your Quran plan.");
    }
    setVisible(true);
  }, []);

  if (!visible) return null;

  const dismissToday = () => {
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, getTodayDateKey());
    } catch {}
    setVisible(false);
  };

  return (
    <section
      aria-label="Ramadan seasonal banner"
      className="rounded-xl border border-gold/40 bg-card px-4 py-3.5 sm:px-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gold/15 text-gold">
          <Moon size={15} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="text-sm font-bold text-foreground">{headline}</div>
          <p className="text-xs text-muted-foreground mt-0.5">{subtext}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
        <Link
          href="/ramadan"
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity"
        >
          <span>Open Ramadan Hub</span>
          <ArrowRight size={13} aria-hidden="true" />
        </Link>
        <button
          type="button"
          onClick={dismissToday}
          aria-label="Dismiss Ramadan banner for today"
          className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
        >
          <X size={15} />
        </button>
      </div>
    </section>
  );
}
