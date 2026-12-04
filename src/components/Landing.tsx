"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  Clapperboard,
  Compass,
  Download,
  GraduationCap,
  Headphones,
  Heart,
  Image as ImageIcon,
  Layers,
  Moon,
  Play,
  Share2,
  ShieldCheck,
  Wand2,
} from "lucide-react";
import Link from "next/link";
import { PRO_PRICE_NGN, FLUTTERWAVE_PRICE_USD } from "../lib/app/plans";
import type { AppUser } from "../lib/app/client";
import { SiteHeader } from "./SiteHeader";
import { BRAND_DESCRIPTION } from "../lib/brand";
import { ContinueCard } from "./quran/ContinueCard";
import { DailyAyahCard } from "./DailyAyahCard";
import { HomeEmailSubscribeCard } from "./HomeEmailSubscribeCard";
import { SocialLinks } from "./SocialLinks";
import { InstallAppButton } from "./InstallAppButton";
import { buildMistakeReportMailto } from "../lib/mistake-report";
import { getActiveDonateUrl } from "../lib/donate";
import {
  EditorialEyebrow,
  EditorialMarquee,
  SealBadge,
} from "./ui/EditorialPrimitives";
import {
  CaptionStudioMockIllustration,
  MakkahSanctuaryIllustration,
  MushafRehalIllustration,
  REDESIGN_PHOTOS,
  RamadanLanternsIllustration,
} from "./illustrations/RedesignMedia";
import {
  HomeRamadanTopStrip,
} from "./ramadan/HomeRamadanAnnouncement";

type Props = {
  onStart: () => void;
  user: AppUser | null;
  onLogin: () => void;
  onSignup: () => void;
  onProjects: () => void;
  onPricing: () => void;
  onSettings: () => void;
  onSignOut: () => void;
  dark: boolean;
  toggleTheme: () => void;
};

type AtlasKey = "ramadan" | "quran" | "khatam" | "adhkar" | "studio";

const ECOSYSTEM_TRACKS = [
  {
    title: "Quran Reader & Tafsir",
    desc: "All 114 audited Uthmani Surahs with inline Tafsir, reciter audio sync, and one-tap caption creation.",
    href: "/quran",
    icon: BookOpen,
    meta: "114 SURAHS",
    photo: REDESIGN_PHOTOS.mushafRehal,
    surfaceClass: "bg-muted text-foreground",
    darkCard: false,
  },
  {
    title: "Madani 604-Page Mushaf",
    desc: "Authentic bordered calligraphic spreads with 604-page scrubber, Juz jump dialog, and verse popovers.",
    href: "/mushaf",
    icon: Layers,
    meta: "604 PAGES",
    photo: REDESIGN_PHOTOS.madinahDawn,
    surfaceClass:
      "bg-[color-mix(in_srgb,var(--brand-primary)_9%,var(--bg-canvas))] text-foreground",
    darkCard: false,
  },
  {
    title: "Adhkar & Tasbih",
    desc: "Morning, Evening, After Salah, Before Sleep & Ramadan supplications with Sahih hadith gradings.",
    href: "/adhkar",
    icon: Moon,
    meta: "5 COLLECTIONS",
    photo: REDESIGN_PHOTOS.courtyardMorning,
    surfaceClass: "bg-secondary text-foreground",
    darkCard: false,
  },
  {
    title: "Hifz & Offline Vault",
    desc: "Spaced memorization queues, mastery heatmaps, and downloadable Quran & audio packs for travel.",
    href: "/planner",
    icon: GraduationCap,
    meta: "OFFLINE READY",
    photo: REDESIGN_PHOTOS.hifzStudy,
    surfaceClass: "bg-card border border-border text-foreground",
    darkCard: false,
  },
  {
    title: "Caption Studio",
    desc: "NLE workspace for 9:16, 16:9 & 1:1 recitation reels with synced Uthmani text and SRT/VTT export.",
    href: "/#/editor",
    icon: Clapperboard,
    meta: "CREATOR WORKSPACE",
    photo: REDESIGN_PHOTOS.studioCreator,
    surfaceClass: "bg-[#14183a] text-white",
    darkCard: true,
  },
];

const EDITORS = ["CapCut", "Premiere Pro", "DaVinci Resolve", "Filmora"];
const BTN_GREEN =
  "inline-flex items-center justify-center gap-2 rounded-full bg-linear-to-b from-[#2cbd6d] to-[#178f4a] px-6 py-3 text-sm font-bold text-white shadow-md shadow-[#178f4a]/25 transition hover:brightness-95";
const BTN_OUTLINE =
  "inline-flex items-center justify-center gap-2 rounded-full border border-border bg-card px-6 py-3 text-sm font-semibold text-foreground transition hover:border-primary hover:text-primary";

export default function Landing({
  onStart,
  user,
  onLogin,
  onSignup,
  onProjects,
  onPricing,
  onSettings,
  onSignOut,
  dark,
  toggleTheme,
}: Props) {
  const hasDonateUrl = Boolean(getActiveDonateUrl());
  const [activeAtlas, setActiveAtlas] = useState<AtlasKey>("ramadan");
  const [totalSignups, setTotalSignups] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/stats/public")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { totalSignups?: unknown } | null) => {
        if (!active || !data || typeof data.totalSignups !== "number") return;
        setTotalSignups(data.totalSignups);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const heroVerse = {
    arabic: "وَإِذَا سَأَلَكَ عِبَادِي عَنِّي فَإِنِّي قَرِيبٌ ۖ أُجِيبُ دَعْوَةَ الدَّاعِ إِذَا دَعَانِ",
    text: "And when My servants ask you concerning Me — indeed I am near. I respond to the invocation of the supplicant when he calls upon Me.",
    ref: "Al-Baqarah · 2:186",
  };

  const atlasItems: Record<
    AtlasKey,
    {
      label: string;
      short: string;
      eyebrow: string;
      title: string;
      metric: string;
      body: string;
      cta: string;
      href: string;
      icon: typeof BookOpen;
      art: React.ReactNode;
    }
  > = {
    ramadan: {
      label: "Ramadan Hub",
      short: "Countdown • Suhoor & Iftar",
      eyebrow: "RAMADAN HUB",
      title: "Live Countdown, Suhoor/Iftar & 6 Shareable Cards",
      metric: "Moon-Sighting Offset • Imsak Buffer • .ics Export",
      body: "Adjust your local moon-sighting offset (-1 / 0 / +1), export an .ics timetable for your calendar, and generate Light, Dark, or Emerald Ramadan share cards in 1:1 or 9:16.",
      cta: "Open Ramadan Hub",
      href: "/ramadan",
      icon: Calendar,
      art: <RamadanLanternsIllustration className="h-85 w-full rounded-2xl" />,
    },
    quran: {
      label: "Quran & Mushaf",
      short: "114 Surahs • 604 Pages",
      eyebrow: "AUDITED UTHMANI CORPUS",
      title: "Distraction-Free Reading With Inline Tafsir & Audio",
      metric: "UthmanicHafs & Amiri Quran • RTL Reader",
      body: "Read verse-by-verse or flip through the bordered 604-page Madani Mushaf spread. Tap any ayah to listen, bookmark, study Tafsir, or open directly in Caption Studio.",
      cta: "Open Quran Index",
      href: "/quran",
      icon: BookOpen,
      art: <MushafRehalIllustration className="h-85 w-full rounded-2xl" />,
    },
    khatam: {
      label: "Khatam & Tracker",
      short: "1x–3x Plans • Last 10 Nights",
      eyebrow: "STEADY DAILY CADENCE",
      title: "30-Day Khatam Matrix & Odd-Night Spotlight",
      metric: "4 Pages Per Salah • Laylat al-Qadr Checklist",
      body: "Calculate calm post-prayer page targets for 1x, 2x, or 3x completions, log daily worship habits, and focus on the odd nights (21, 23, 25, 27, 29).",
      cta: "Open Khatam Planner",
      href: "/ramadan/khatam",
      icon: CheckCircle2,
      art: (
        <img
          src={REDESIGN_PHOTOS.eveningArchway}
          alt="Carved stone archway overlooking minarets at sunset"
          loading="lazy"
          decoding="async"
          className="h-85 w-full rounded-2xl object-cover"
        />
      ),
    },
    adhkar: {
      label: "Adhkar & Listen",
      short: "Tasbih Counters • Qaris",
      eyebrow: "HISN AL-MUSLIM & STUDIO AUDIO",
      title: "Authenticated Remembrances & Gapless Recitations",
      metric: "Sahih / Hasan Gradings • Surah Recitations",
      body: "Tap through tactile tasbih counters across Morning, Evening, After Salah, Before Sleep, and Ramadan collections—paired with full Qari Surah playback.",
      cta: "Explore Adhkar Hub",
      href: "/adhkar",
      icon: Headphones,
      art: (
        <img
          src={REDESIGN_PHOTOS.audioRecitation}
          alt="Studio recitation microphone and Mushaf"
          loading="lazy"
          decoding="async"
          className="h-85 w-full rounded-2xl object-cover"
        />
      ),
    },
    studio: {
      label: "Caption Studio",
      short: "Timeline • SRT/VTT Export",
      eyebrow: "CREATOR WORKSPACE",
      title: "Synced Arabic & Translation Captions in Minutes",
      metric: "Zero Manual Retyping • 9:16, 16:9 & 1:1",
      body: "Load any Surah range onto the audio-synced timeline, style typography and position live, and export UTF-8 SRT or VTT subtitle files straight to your editor.",
      cta: "Open Caption Studio",
      href: "/#/editor",
      icon: Clapperboard,
      art: <CaptionStudioMockIllustration className="h-85 w-full rounded-2xl" />,
    },
  };

  const currentAtlas = atlasItems[activeAtlas];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader
        onStart={onStart}
        user={user}
        onLogin={onLogin}
        onSignup={onSignup}
        onProjects={onProjects}
        onPricing={onPricing}
        onSettings={onSettings}
        onSignOut={onSignOut}
        dark={dark}
        toggleTheme={toggleTheme}
      />

      <HomeRamadanTopStrip />

      {/* 1. MONUMENTAL EDITORIAL DARK HERO */}
      <section id="top" className="scroll-mt-20 relative overflow-hidden bg-[#0c1329] text-white">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 76% 36%, rgba(46, 189, 110, 0.16), transparent 52%), radial-gradient(circle at 14% 80%, rgba(26, 37, 71, 0.72), transparent 50%)",
          }}
        />

        <div className="relative z-10 mx-auto grid max-w-330 items-center gap-12 px-4 pt-12 pb-16 sm:px-6 lg:grid-cols-12 lg:gap-14 lg:px-8 lg:pt-18 lg:pb-20">
          {/* Left Editorial Copy */}
          <div className="editorial-arrive space-y-6 lg:col-span-6">
            {/* <div className="flex flex-wrap items-center gap-3">
              <EditorialEyebrow darkSurface>AAYAH STUDIO • QURAN &amp; CREATOR SANCTUARY</EditorialEyebrow>
              <span className="font-mono-meta rounded-full border border-[#263662] bg-[#141e3d] px-2.5 py-0.5 text-[10px] font-semibold text-[#9aa6c4]">
                OPEN ACCESS
              </span>
            </div> */}

            <h1 className="text-4xl font-extrabold tracking-[-0.04em] leading-[1.04] text-white sm:text-6xl lg:text-[68px]">
              Read the Quran.
              <span className="mt-1 block text-[#2ebd6e]">Create with it.</span>
            </h1>

            <p className="max-w-lg text-base leading-relaxed text-[#9aa6c4] sm:text-[17px]">
              {BRAND_DESCRIPTION}
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link
                href="/quran"
                data-tour="hero-read-quran"
                className="inline-flex items-center gap-2.5 rounded-full bg-[#2ebd6e] px-6 py-3.5 text-sm font-extrabold text-[#0c1329] transition-all hover:-translate-y-0.5 hover:bg-[#4cd68a]"
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                Read the Quran
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              <button
                type="button"
                data-tour="hero-create-captions"
                onClick={onStart}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#263662] bg-[#141e3d]/80 px-5 py-3.5 text-sm font-semibold text-[#eef2fb] transition-all hover:-translate-y-0.5 hover:border-[#2ebd6e] hover:text-[#4cd68a]"
              >
                <Clapperboard className="h-4 w-4 text-[#2ebd6e]" aria-hidden="true" />
                Create captions
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <Link
                href="/how-it-works"
                className="inline-flex items-center gap-1.5 px-2 py-2 text-xs font-semibold text-[#9aa6c4] hover:text-white"
              >
                <Compass className="h-3.5 w-3.5 text-[#4cd68a]" aria-hidden="true" />
                How it works
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#263662] pt-5 text-xs text-[#9aa6c4]">
              <span className="inline-flex items-center gap-1.5 text-[#eef2fb]">
                <ShieldCheck className="h-4 w-4 text-[#2ebd6e]" aria-hidden="true" />
                No signup needed to read, listen, track Ramadan, or try your first export
              </span>
              <span className="font-mono-meta text-[11px] text-[#4cd68a]">
                114 Surahs • 604 Pages • SRT/VTT
              </span>
            </div>
          </div>

          {/* Right Chamfered Architectural Frame */}
          <div className="relative lg:col-span-6 lg:pl-4">
            <figure className="relative isolate mx-auto max-w-135">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-3.5 -bottom-3.5 top-4 left-4 -z-10 border border-[#2ebd6e]/80"
              />

              <div className="chamfer-frame relative overflow-hidden bg-[#141e3d] shadow-2xl">
                <MakkahSanctuaryIllustration priority className="block h-100 sm:h-110 w-full" />
                <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-[#0c1329]/85 via-transparent to-[#0c1329]/15" />

                {/* Floating Synced Caption Preview Card */}
                <div className="absolute right-4 bottom-4 left-4 rounded-2xl border border-[#2ebd6e]/40 bg-[#0c1329]/90 p-4 text-white backdrop-blur-md shadow-xl sm:right-5 sm:bottom-5 sm:left-5">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-meta inline-flex items-center gap-1.5 rounded-full bg-[#2ebd6e]/20 px-2.5 py-0.5 text-[10px] font-bold text-[#4cd68a]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#4cd68a]" />
                      SYNCED CAPTION • {heroVerse.ref.toUpperCase()}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Link
                        href="/quran/2#ayah-186"
                        className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
                      >
                        <Play className="h-3 w-3" aria-hidden="true" /> Read
                      </Link>
                      <button
                        type="button"
                        onClick={onStart}
                        className="inline-flex items-center gap-1 rounded-full bg-[#2ebd6e] px-2.5 py-1 text-[11px] font-bold text-[#0c1329] hover:bg-[#4cd68a]"
                      >
                        <Wand2 className="h-3 w-3" aria-hidden="true" /> Studio
                      </button>
                    </div>
                  </div>
                  <p
                    translate="no"
                    dir="rtl"
                    lang="ar"
                    className="font-quran text-right text-lg leading-[1.9] text-white sm:text-xl"
                  >
                    {heroVerse.arabic}
                  </p>
                  <p className="mt-1 text-xs text-[#eef2fb]/85 line-clamp-2">
                    “{heroVerse.text}”
                  </p>
                </div>
              </div>

              <figcaption className="font-mono-meta mt-5 flex items-center justify-between text-[10px] uppercase tracking-[0.08em] text-[#9aa6c4]">
                <span>MASJID AL-HARAM • REVERENT DESIGN</span>
                <span className="font-bold text-[#4cd68a]">UTHMANI • RTL</span>
              </figcaption>
            </figure>
          </div>
        </div>

        {/* Scrolling Platform Standard Marquee Ribbon */}
        <EditorialMarquee />
      </section>

      {/* LIVE DAILY HUB STRIP, CONTINUE READING & DAILY AYAH */}
      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8 space-y-6">
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-4 py-3 sm:px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-emerald-600/15 text-emerald-700 dark:text-emerald-300">
              <CalendarCheck size={15} aria-hidden="true" />
            </span>
            <div>
              <span className="font-semibold text-foreground">Your Daily Routine</span>
              <span className="text-muted-foreground">
                {" "}
                — Daily Ayah, Adhkar, Hifz &amp; Friday Surah Al-Kahf in one calm view.
              </span>
            </div>
          </div>
          <Link
            href="/today"
            className="inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 rounded-full bg-emerald-600 hover:bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white transition-colors"
          >
            Open Today <ArrowRight size={13} />
          </Link>
        </div>
        <ContinueCard />
        <DailyAyahCard />
        <HomeEmailSubscribeCard user={user} />
      </div>

      {/* 2. EDITORIAL MISSION BRIEF + PHOTO DIPTYCH + 4-STAGE JOURNEY */}
      <section id="read" className="cv-auto scroll-mt-20 border-b border-border bg-background py-16 lg:py-22">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <EditorialEyebrow>THE PLATFORM BRIEF</EditorialEyebrow>
              <h2 className="text-3xl font-extrabold tracking-[-0.04em] leading-[1.06] text-foreground sm:text-5xl">
                A calm place to read.{" "}
                <span className="text-primary">Engineered for creators.</span>
              </h2>
              <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
                Too many Quran apps hide daily reading behind accounts and clutter, while video editors struggle with broken Arabic diacritics. Aayah Studio unites an open Mushaf, Adhkar, and Ramadan companion with a dedicated caption timeline.
              </p>
              <div className="flex flex-wrap gap-x-8 gap-y-2 pt-2 text-xs text-muted-foreground">
                <span>
                  <strong className="font-mono-meta text-foreground">114</strong> Audited Surahs
                </span>
                <span>
                  <strong className="font-mono-meta text-foreground">604</strong> Madani Mushaf Pages
                </span>
                <span>
                  <strong className="font-mono-meta text-foreground">
                    {totalSignups !== null ? totalSignups.toLocaleString() : "—"}
                  </strong>{" "}
                  Community Sign-ups
                </span>
              </div>
            </div>

            {/* Diptych + Rub el Hizb Seal Badge */}
            <div className="lg:col-span-5">
              <div className="relative mx-auto max-w-md pb-7">
                <div className="grid grid-cols-12 gap-3 items-end">
                  <div className="col-span-7 overflow-hidden rounded-2xl border border-border shadow-xl">
                    <img
                      src={REDESIGN_PHOTOS.mushafRehal}
                      alt="Sunlit Quran on carved wooden rehal"
                      loading="lazy"
                      decoding="async"
                      className="h-60 w-full object-cover"
                    />
                  </div>
                  <div className="col-span-5 overflow-hidden rounded-2xl border border-border shadow-xl">
                    <img
                      src={REDESIGN_PHOTOS.studioCreator}
                      alt="Creator editing desk with monitor and microphone"
                      loading="lazy"
                      decoding="async"
                      className="h-48 w-full object-cover"
                    />
                  </div>
                </div>
                <div className="absolute -bottom-3 left-1/2 -translate-x-1/2">
                  <SealBadge
                    size="lg"
                    tone="surface"
                    className="drop-shadow-[0_10px_22px_rgba(20,24,58,0.18)] dark:drop-shadow-[0_10px_24px_rgba(0,0,0,0.45)]"
                  >
                    <BookOpen className="h-7 w-7 stroke-[2]" aria-hidden="true" />
                  </SealBadge>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Stage Numbered Journey */}
          <div id="how" className="scroll-mt-20 mt-14 border-t border-border pt-10">
            <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
              <EditorialEyebrow>THE FOUR-STAGE FLOW</EditorialEyebrow>
              <Link
                href="/how-it-works"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
              >
                See full workflow guide <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <ol className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  num: "01",
                  tag: "DAILY RECITATION",
                  title: "Read in Uthmani or Mushaf",
                  body: "Switch seamlessly between verse-by-verse Tafsir cards and the bordered 604-page Madani Mushaf.",
                  href: "/quran",
                },
                {
                  num: "02",
                  tag: "REMEMBRANCE",
                  title: "Anchor Morning & Evening",
                  body: "Keep daily Adhkar with authentic Sahih gradings, tactile tasbih counters, and Qari audio.",
                  href: "/adhkar",
                },
                {
                  num: "03",
                  tag: "RAMADAN COMPASS",
                  title: "Pace Khatam & Last 10 Nights",
                  body: "Track 1x–3x Quran completion, local Suhoor/Iftar with moon-sighting offset, and odd-night goals.",
                  href: "/ramadan",
                },
                {
                  num: "04",
                  tag: "CAPTION STUDIO",
                  title: "Turn Verses into Captions",
                  body: "Pick any surah and ayah range, preview over your recitation, and export timed SRT or VTT.",
                  href: "/#/editor",
                },
              ].map((step) => (
                <li key={step.num} className="group flex flex-col justify-between space-y-3">
                  <div>
                    <span className="font-mono-meta block text-5xl font-extrabold tracking-tighter text-foreground group-hover:text-primary transition-colors">
                      {step.num}
                    </span>
                    <p className="font-mono-meta mt-4 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                      {step.tag}
                    </p>
                    <h3 className="mt-2 text-lg font-extrabold tracking-tight text-foreground">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{step.body}</p>
                  </div>
                  <Link
                    href={step.href}
                    onClick={
                      step.href === "/#/editor"
                        ? (e) => {
                            e.preventDefault();
                            onStart();
                          }
                        : undefined
                    }
                    className="inline-flex items-center gap-1 pt-2 text-xs font-bold text-primary hover:underline"
                  >
                    Open <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* 3. FIVE TOP-BORDERED EDITORIAL TRACKS */}
      <section className="cv-auto bg-background py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 grid gap-6 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7 space-y-3">
              <EditorialEyebrow>FIVE CORE TRACKS</EditorialEyebrow>
              <h2 className="text-3xl font-extrabold tracking-[-0.04em] leading-[1.06] text-foreground sm:text-5xl">
                Everything you need, <span className="text-primary">organized cleanly.</span>
              </h2>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground lg:col-span-5">
              Jump directly into any track—from open daily Quran reading and offline Mushaf packs to full caption creation.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {ECOSYSTEM_TRACKS.map((track) => {
              const Icon = track.icon;
              return (
                <Link
                  key={track.href}
                  href={track.href}
                  onClick={
                    track.href === "/#/editor"
                      ? (e) => {
                          e.preventDefault();
                          onStart();
                        }
                      : undefined
                  }
                  data-tour={track.href === "/listen" ? "feature-listen" : undefined}
                  className={`editorial-track-card group flex flex-col justify-between overflow-hidden rounded-2xl text-left ${track.surfaceClass}`}
                >
                  <div>
                    <div className="relative h-28 w-full overflow-hidden">
                      <img
                        src={track.photo}
                        alt={track.title}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-linear-to-t from-[#0c1329]/60 via-transparent to-transparent" />
                      <div className="absolute bottom-2 left-3">
                        <SealBadge size="sm" tone="emerald" className="h-8 w-8">
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        </SealBadge>
                      </div>
                    </div>
                    <div className="p-4 pb-2">
                      <p
                        className={`font-mono-meta text-[10px] font-bold uppercase tracking-widest ${
                          track.darkCard ? "text-[#4cd68a]" : "text-primary"
                        }`}
                      >
                        {track.meta}
                      </p>
                      <h3 className="mt-1 text-base font-extrabold tracking-tight leading-snug">
                        {track.title}
                      </h3>
                      <p
                        className={`mt-2 text-xs leading-relaxed ${
                          track.darkCard ? "text-[#9aa6c4]" : "text-muted-foreground"
                        }`}
                      >
                        {track.desc}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`mt-3 inline-flex items-center gap-1 px-4 pb-4 text-xs font-bold ${
                      track.darkCard ? "text-[#4cd68a]" : "text-primary"
                    }`}
                  >
                    Explore <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </Link>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-5 text-xs text-muted-foreground">
            <span>All worship tools stay open access &amp; offline-ready in your browser.</span>
            <div className="flex flex-wrap items-center gap-5">
              <Link href="/today" className="font-bold text-primary hover:underline">
                Open Today Dashboard →
              </Link>
              <Link href="/listen" data-tour="feature-listen" className="font-bold text-foreground hover:text-primary">
                Listen to Surahs →
              </Link>
              <Link href="/offline" className="font-bold text-foreground hover:text-primary">
                Manage Offline Downloads →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 4. INTERACTIVE PLATFORM ATLAS */}
      <section className="cv-auto border-y border-border bg-muted/60 py-16 lg:py-22">
        <div className="mx-auto max-w-7xl space-y-8 px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-6">
              <EditorialEyebrow>INTERACTIVE PLATFORM ATLAS</EditorialEyebrow>
              <h2 className="text-3xl font-extrabold tracking-[-0.04em] leading-[1.06] text-foreground sm:text-5xl">
                Every rhythm of <span className="text-primary">Ramadan &amp; daily worship.</span>
              </h2>

              <div className="surface-card rounded-2xl p-6 space-y-3">
                <span className="font-mono-meta text-[10px] font-bold uppercase tracking-[0.12em] text-primary">
                  {currentAtlas.eyebrow}
                </span>
                <h3 className="text-xl font-extrabold tracking-tight text-foreground">
                  {currentAtlas.title}
                </h3>
                <p className="font-mono-meta text-xs font-semibold text-primary">
                  {currentAtlas.metric}
                </p>
                <p className="text-sm leading-relaxed text-muted-foreground">{currentAtlas.body}</p>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Link
                    href={currentAtlas.href}
                    onClick={
                      currentAtlas.href === "/#/editor"
                        ? (e) => {
                            e.preventDefault();
                            onStart();
                          }
                        : undefined
                    }
                    className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-xs font-bold text-primary-foreground hover:brightness-95"
                  >
                    {currentAtlas.cta} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  {activeAtlas === "ramadan" && (
                    <Link
                      href="/ramadan#share-cards"
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-4 py-2.5 text-xs font-bold text-foreground hover:border-primary"
                    >
                      <Share2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Share Cards
                    </Link>
                  )}
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative overflow-hidden rounded-3xl border border-border bg-[#0c1329] shadow-2xl">
                {currentAtlas.art}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-[#0c1329]/85 to-transparent p-5 text-white">
                  <span className="font-mono-meta text-[10px] font-bold uppercase tracking-widest text-[#4cd68a]">
                    {currentAtlas.label}
                  </span>
                  <p className="text-sm font-bold">{currentAtlas.metric}</p>
                </div>
              </div>
            </div>
          </div>

          {/* 5-Button Selector Rail */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {(Object.keys(atlasItems) as AtlasKey[]).map((key) => {
              const item = atlasItems[key];
              const Icon = item.icon;
              const isCurrent = activeAtlas === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveAtlas(key)}
                  className={`flex items-center gap-3.5 rounded-2xl border p-3.5 text-left transition-all ${
                    isCurrent
                      ? "border-[#14183a] bg-[#14183a] text-white shadow-lg"
                      : "border-border bg-card text-foreground hover:-translate-y-0.5 hover:border-primary"
                  }`}
                >
                  <SealBadge size="sm" tone={isCurrent ? "emerald" : "muted"}>
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </SealBadge>
                  <div className="min-w-0">
                    <span className="block truncate text-sm font-bold">{item.label}</span>
                    <small
                      className={`block truncate text-[11px] ${
                        isCurrent ? "text-[#9aa6c4]" : "text-muted-foreground"
                      }`}
                    >
                      {item.short}
                    </small>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. DARK NAVY CAPTION STUDIO & CREATOR LENSES */}
      <section id="editors" className="cv-auto scroll-mt-20 bg-[#0c1329] py-18 text-white">
        <div className="mx-auto max-w-7xl space-y-12 px-4 sm:px-6 lg:px-8">
          <div className="grid items-end gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-6">
              <EditorialEyebrow darkSurface>CAPTION STUDIO WORKSPACE</EditorialEyebrow>
              <h2 className="text-3xl font-extrabold tracking-[-0.04em] leading-[1.06] sm:text-5xl">
                Works with any editor that imports subtitles.
              </h2>
            </div>
            <div className="space-y-4 lg:col-span-6">
              <p className="text-sm leading-relaxed text-[#9aa6c4] sm:text-base">
                Pick a Surah range, layer Arabic, translation, and transliteration, then export UTF-8 SRT or VTT ready for {EDITORS.join(", ")}.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onStart}
                  className="inline-flex items-center gap-2 rounded-full bg-[#2ebd6e] px-5 py-2.5 text-xs font-extrabold text-[#0c1329] hover:bg-[#4cd68a]"
                >
                  Open the editor <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <Link
                  href="/editors"
                  className="inline-flex items-center gap-2 rounded-full border border-[#263662] bg-[#141e3d] px-5 py-2.5 text-xs font-semibold text-white hover:border-[#2ebd6e]"
                >
                  Explore Editors Guide
                </Link>
              </div>
            </div>
          </div>

          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="relative isolate">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-3 -bottom-3 top-3 left-3 -z-10 border border-[#2ebd6e]/60"
                />
                <div className="chamfer-frame overflow-hidden shadow-2xl">
                  <CaptionStudioMockIllustration className="h-90 w-full" />
                </div>
              </div>
              <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {EDITORS.map((e) => (
                  <li
                    key={e}
                    className="rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-center text-xs font-semibold text-white/90"
                  >
                    {e}
                  </li>
                ))}
              </ul>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-5">
              {[
                {
                  kicker: "SCRIPT ACCURACY",
                  title: "Zero Manual Retyping",
                  copy: "Audited Uthmani Arabic & translations shown directly as published with full attribution.",
                  icon: ShieldCheck,
                },
                {
                  kicker: "ASPECT RATIOS",
                  title: "9:16, 16:9 & 1:1",
                  copy: "Switch cleanly between vertical Reels, widescreen YouTube, and square social frames.",
                  icon: Layers,
                },
                {
                  kicker: "VISUAL ATMOSPHERE",
                  title: "Live Recitation Sync",
                  copy: "Preview verse styling live over your audio with exact timing and placement controls.",
                  icon: ImageIcon,
                },
                {
                  kicker: "OPEN SUBTITLES",
                  title: "SRT & VTT Export",
                  copy: "Download timed SRT or VTT subtitle files and drop them straight onto any video timeline.",
                  icon: Download,
                },
              ].map((lens) => {
                const Icon = lens.icon;
                return (
                  <div
                    key={lens.title}
                    className="rounded-2xl border border-[#2ebd6e]/25 bg-[#141e3d]/85 p-5 space-y-3"
                  >
                    <SealBadge size="sm" tone="emerald">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </SealBadge>
                    <div>
                      <p className="font-mono-meta text-[10px] font-bold tracking-[0.12em] text-[#4cd68a]">
                        {lens.kicker}
                      </p>
                      <h3 className="mt-1 text-base font-extrabold text-white">{lens.title}</h3>
                      <p className="mt-2 border-t border-white/10 pt-2 text-xs leading-relaxed text-[#9aa6c4]">
                        {lens.copy}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 6. PRICING & SUPPORT SECTION */}
      <section id="pricing" className="cv-auto scroll-mt-20 mx-auto max-w-275 px-4 py-16 sm:px-6 lg:px-8 md:py-22 space-y-12">
        <div className="text-center space-y-3">
          <EditorialEyebrow className="justify-center">TRANSPARENT PLANS</EditorialEyebrow>
          <h2 className="text-3xl font-extrabold tracking-[-0.04em] sm:text-4xl">
            Free to begin, Pro when you grow
          </h2>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {[
            {
              name: "Free",
              amount: "$0",
              conversion: null,
              items: [
                "Up to 3 saved projects",
                "SRT and VTT export",
                "Up to 20 verses per export",
                "Preview, style and sync tools",
              ],
              pro: false,
            },
            {
              name: "Pro",
              amount: `$${FLUTTERWAVE_PRICE_USD}`,
              conversion: `₦${Math.round(PRO_PRICE_NGN).toLocaleString()}`,
              items: [
                "Unlimited projects and verses",
                "SRT and VTT export",
                "Custom style presets",
                "Priority support",
              ],
              pro: true,
            },
          ].map((p) => (
            <div
              key={p.name}
              className={`rounded-2xl bg-card p-6 sm:p-8 transition-shadow hover:shadow-lg ${
                p.pro ? "border-2 border-accent" : "border border-border"
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 sm:gap-2">
                <h3 className="text-lg sm:text-xl font-bold text-foreground">{p.name}</h3>
                <div className="flex flex-wrap items-baseline gap-1.5">
                  <span className="text-2xl sm:text-3xl font-bold text-foreground">{p.amount}</span>
                  {p.conversion && (
                    <span className="text-xs sm:text-sm font-medium text-muted-foreground">
                      ({p.conversion})
                    </span>
                  )}
                  <span className="text-xs sm:text-sm text-muted-foreground"> /month</span>
                </div>
              </div>
              <ul className="mt-5 sm:mt-6 space-y-2.5 sm:space-y-3">
                {p.items.map((i) => (
                  <li key={i} className="flex gap-2.5 sm:gap-3 text-xs sm:text-sm text-muted-foreground">
                    <Check size={17} className="mt-0.5 shrink-0 text-gold" aria-hidden="true" />
                    {i}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={p.pro ? onPricing : onStart}
                className={`${p.pro ? BTN_GREEN : BTN_OUTLINE} mt-6 sm:mt-8 w-full min-h-11`}
              >
                {p.pro ? "Go Pro" : "Start free"}
              </button>
            </div>
          ))}
        </div>

        {/* Journal + Support Dual Editorial Banner */}
        <div className="grid gap-6 md:grid-cols-2">
          <div className="relative overflow-hidden rounded-3xl border border-border bg-[#0c1329] p-7 text-white flex flex-col justify-between shadow-xl min-h-55">
            <img
              src={REDESIGN_PHOTOS.mushafRehal}
              alt="Open Quran Mushaf on carved rehal"
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover opacity-30"
            />
            <div className="absolute inset-0 bg-linear-to-r from-[#0c1329]/95 via-[#0c1329]/80 to-[#0c1329]/45" />
            <div className="relative z-10">
              <span className="font-mono-meta rounded-full bg-[#2ebd6e]/20 px-3 py-1 text-[11px] font-bold text-[#4cd68a]">
                JOURNAL &amp; GUIDES
              </span>
              <h3 className="mt-4 text-2xl font-extrabold tracking-tight text-white">
                Read reflections on Hifz, Adhkar &amp; Ramadan
              </h3>
              <p className="mt-2 max-w-md text-sm text-[#eef2fb]/80">
                Explore practical guides on memorization routines, daily remembrance, and caption craft.
              </p>
            </div>
            <div className="relative z-10 mt-5">
              <Link
                href="/blog"
                className="inline-flex items-center gap-2 rounded-full bg-[#2ebd6e] px-5 py-2.5 text-xs font-extrabold text-[#0c1329] hover:bg-[#4cd68a]"
              >
                Visit the Journal <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-3xl border-t-[3px] border-[#2ebd6e] bg-[#14183a] p-7 text-white flex flex-col justify-between shadow-xl min-h-55">
            <img
              src={REDESIGN_PHOTOS.makkahHero}
              alt="Masjid al-Haram illuminated at twilight"
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover opacity-30"
            />
            <div className="absolute inset-0 bg-linear-to-r from-[#0c1329]/95 via-[#0c1329]/80 to-[#0c1329]/45" />
            <div className="relative z-10">
              <span className="font-mono-meta inline-flex items-center gap-1.5 rounded-full bg-[#2ebd6e]/20 px-3 py-1 text-[11px] font-bold text-[#4cd68a]">
                <Heart className="h-3 w-3" aria-hidden="true" /> OPEN WORSHIP INFRASTRUCTURE
              </span>
              <h3 className="mt-4 text-2xl font-extrabold tracking-tight">
                Free &amp; ad-free Quran access for everyone
              </h3>
              <p className="mt-2 max-w-md text-sm text-[#eef2fb]/80">
                Help keep audio recitations, offline Mushaf packs, and Ramadan reminders accessible worldwide.
              </p>
            </div>
            <div className="relative z-10 mt-5">
              <Link
                href={hasDonateUrl ? "/donate" : "/sources"}
                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-extrabold text-[#14183a] hover:bg-[#eef3f7]"
              >
                {hasDonateUrl ? "Support Aayah Studio" : "View Authentic Sources"}{" "}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t-2 border-primary/40 bg-navy text-white/70">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 md:grid-cols-3 md:px-8">
          <div className="text-white">
            <div className="editorial-wordmark-group flex items-center gap-2.5 mb-3">
              <picture className="editorial-seal-spin size-9 block shrink-0">
                <source srcSet="/brand/ayah-badge-dark-48.webp" type="image/webp" />
                <img
                  src="/brand/ayah-badge-dark-48.png"
                  alt="Aayah Studio"
                  width={36}
                  height={36}
                  loading="lazy"
                  decoding="async"
                  className="size-9 object-contain"
                />
              </picture>
              <span className="font-display text-lg font-bold tracking-tight">
                <span className="text-gold">Aayah</span> Studio
              </span>
            </div>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/60">
              Read the Quran with translation, tafsir and recitation, and create caption files for your recitation videos.
            </p>
            <SocialLinks variant="dark" className="mt-4" />
          </div>
          <div>
            <h4 className="mb-3 text-sm font-bold text-white">Attribution</h4>
            <p className="text-sm leading-relaxed">
              Quran data, translations and recitation audio are provided by{" "}
              <a
                className="underline hover:text-[#6fe3a0]"
                href="https://ummahapi.com/api/docs"
                target="_blank"
                rel="noreferrer"
              >
                UmmahAPI
              </a>{" "}
              (Quran text from Tanzil.net, CC BY 3.0; translations via quran.com) and are shown exactly as published. The author of each translation and the reciter are credited in the editor and in every export screen.
            </p>
          </div>
          <div>
            <h4 className="mb-3 text-sm font-bold text-white">Contact</h4>
            <a
              className="block text-sm hover:text-[#6fe3a0]"
              href="mailto:aayahstudiomail@gmail.com"
            >
              Aayah Studio support (aayahstudiomail@gmail.com)
            </a>
            <div className="mt-3 flex flex-wrap gap-4 text-sm">
              <Link className="hover:text-[#6fe3a0]" href="/">
                Home
              </Link>
              <Link className="hover:text-[#6fe3a0]" href="/today">
                Today
              </Link>
              <Link className="hover:text-[#6fe3a0]" href="/ramadan">
                Ramadan
              </Link>
              <Link className="hover:text-[#6fe3a0]" href="/quran">
                Quran
              </Link>
              <Link className="hover:text-[#6fe3a0]" href="/mushaf">
                Mushaf
              </Link>
              <Link className="hover:text-[#6fe3a0]" href="/adhkar">
                Adhkar
              </Link>
              <Link className="hover:text-[#6fe3a0]" href="/listen">
                Listen
              </Link>
              <Link className="hover:text-[#6fe3a0]" href="/offline">
                Offline Downloads
              </Link>
              <Link className="hover:text-[#6fe3a0]" href="/sources">
                Sources
              </Link>
              <a
                suppressHydrationWarning
                className="hover:text-[#6fe3a0]"
                href={buildMistakeReportMailto()}
              >
                Report a mistake
              </a>
              <Link className="hover:text-[#6fe3a0]" href="/guide">
                Guide
              </Link>
              <Link className="hover:text-[#6fe3a0]" href="/editors">
                Editors
              </Link>
              <Link className="hover:text-[#6fe3a0]" href="/blog">
                Blog
              </Link>
              <Link className="hover:text-[#6fe3a0]" href="/terms">
                Terms of use
              </Link>
              <Link className="hover:text-[#6fe3a0]" href="/privacy">
                Privacy policy
              </Link>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.removeItem("cookie_consent_choice");
                  } catch {}
                  window.dispatchEvent(new CustomEvent("cookie-consent:reset"));
                }}
                className="hover:text-[#6fe3a0] text-left cursor-pointer"
              >
                Cookie settings
              </button>
              <Link className="hover:text-[#6fe3a0]" href="/refunds">
                Refunds
              </Link>
              <Link className="hover:text-[#6fe3a0]" href="/contact">
                Contact
              </Link>
              {hasDonateUrl && (
                <Link className="hover:text-[#6fe3a0]" href="/donate">
                  Donate
                </Link>
              )}
              <span data-tour="install-app-footer" className="inline-flex items-center">
                <InstallAppButton />
              </span>
            </div>
          </div>
        </div>
        <div className="border-t border-white/10 px-5 py-5 text-center text-xs">
          © Aayah Studio
        </div>
      </footer>
    </div>
  );
}
