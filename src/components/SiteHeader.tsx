"use client";

import { useState, useRef, useEffect, KeyboardEvent } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import {
  ArrowRight,
  Menu,
  X,
  ChevronDown,
  BookOpen,
  Headphones,
  Compass,
  Bookmark,
  Heart,
  HelpCircle,
  UserRound,
  HardDrive,
  Sunrise,
  Sunset,
  Clock,
  Moon,
  Calendar,
} from "lucide-react";
import { REDESIGN_PHOTOS } from "./illustrations/RedesignMedia";
import { DuaHandsIcon } from "./icons/DuaHandsIcon";
import { Logo, ThemeToggle, useTheme } from "./shared";
import AccountMenu from "./AccountMenu";
import { useSession, type AppUser } from "@/lib/app/client";
import type { AuthMode } from "./AuthDialog";
import { NAV_ITEMS, isActive } from "@/lib/nav";
import { loadRamadanSettings, shouldShowRamadanNav } from "@/lib/ramadan/dates";
import { ToursMenu } from "./tour/ToursMenu";
import { InstallAppButton } from "./InstallAppButton";
import { PrayerTimesHeaderChip } from "./prayer-times/PrayerTimesHeaderChip";

const AuthDialog = dynamic(() => import("./AuthDialog"), { ssr: false });

type SiteHeaderProps = {
  onStart?: () => void;
  user?: AppUser | null;
  onLogin?: () => void;
  onSignup?: () => void;
  onProjects?: () => void;
  onPricing?: () => void;
  onSettings?: () => void;
  onSignOut?: () => void;
  dark?: boolean;
  toggleTheme?: () => void;
};

function renderNavIcon(icon?: string) {
  switch (icon) {
    case "BookOpen":
      return <BookOpen size={16} aria-hidden="true" />;
    case "Headphones":
      return <Headphones size={16} aria-hidden="true" />;
    case "Compass":
      return <Compass size={16} aria-hidden="true" />;
    case "Bookmark":
      return <Bookmark size={16} aria-hidden="true" />;
    case "Calendar":
      return <Calendar size={16} aria-hidden="true" />;
    case "HardDrive":
      return <HardDrive size={16} aria-hidden="true" />;
    case "Hand":
    case "DuaHands":
      return <DuaHandsIcon size={16} />;
    case "Sunrise":
      return <Sunrise size={16} aria-hidden="true" />;
    case "Sunset":
      return <Sunset size={16} aria-hidden="true" />;
    case "Clock":
      return <Clock size={16} aria-hidden="true" />;
    case "Moon":
      return <Moon size={16} aria-hidden="true" />;
    default:
      return <HelpCircle size={16} aria-hidden="true" />;
  }
}

const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  not_configured: "Google sign-in is not configured on this server yet.",
  cancelled: "Google sign-in was cancelled.",
  expired: "Your Google sign-in session expired. Please try again.",
  unverified_email: "Your Google account needs a verified email address.",
  account_conflict: "This email is already linked to a different Google account.",
  failed: "We couldn't sign you in with Google. Please try again.",
};

export function SiteHeader({
  onStart,
  user = null,
  onLogin,
  onSignup,
  onProjects,
  onPricing,
  onSettings,
  onSignOut,
  dark: propDark,
  toggleTheme: propToggle,
}: SiteHeaderProps) {
  const session = useSession();
  const [authModal, setAuthModal] = useState<AuthMode | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const activeUser = user !== null ? user : session.user;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileOpenSections, setMobileOpenSections] = useState<Record<string, boolean>>({});
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);

  const navContainerRef = useRef<HTMLElement>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const itemRefs = useRef<Record<string, (HTMLAnchorElement | null)[]>>({});

  const pathname = usePathname();
  const themeHook = useTheme();
  const [showRamadanNav, setShowRamadanNav] = useState(true);
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    setShowRamadanNav(shouldShowRamadanNav(new Date(), loadRamadanSettings().startOffsetDays));
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOnline(navigator.onLine);
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  const resolveNavHref = (href: string) => {
    if (isOnline) return href;
    if (href === "/mushaf") return "/offline/mushaf";
    if (href === "/quran") return "/offline/read";
    return href;
  };

  const visibleNavItems = NAV_ITEMS.filter((item) =>
    item.href === "/ramadan" ? showRamadanNav : true
  );

  const dark = propDark !== undefined ? propDark : themeHook.dark;
  const toggleTheme = propToggle !== undefined ? propToggle : themeHook.toggle;

  const pillClass = (active: boolean) =>
    `relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 xl:px-3.5 py-1.5 text-[12px] xl:text-[13px] font-semibold tracking-tight transition-all focus-visible:outline-2 focus-visible:outline-ring ${
      active
        ? "bg-[#14183a] text-white shadow-xs dark:bg-[#2ebd6e] dark:text-[#0c1329]"
        : "text-foreground/85 hover:bg-card hover:text-primary"
    }`;

  const closeMobileMenu = () => {
    setMobileMenuOpen(false);
    setMobileOpenSections({});
  };

  const isQuranOrListen =
    pathname === "/quran" ||
    pathname?.startsWith("/quran/") ||
    pathname === "/listen" ||
    pathname?.startsWith("/listen/");

  // Surface Google OAuth redirect errors and clean ?google_error= from URL
  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const code = sp.get("google_error");
    if (!code) return;
    sp.delete("google_error");
    const qs = sp.toString();
    const cleanUrl = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
    window.history.replaceState({}, document.title, cleanUrl);
    setAuthError(GOOGLE_ERROR_MESSAGES[code] ?? GOOGLE_ERROR_MESSAGES.failed);
    setAuthModal("login");
  }, []);

  // Close dropdown on pathname change
  useEffect(() => {
    setOpenDropdown(null);
    setMobileMenuOpen(false);
  }, [pathname]);

  // Click outside to close desktop dropdowns
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        navContainerRef.current &&
        !navContainerRef.current.contains(event.target as Node)
      ) {
        setOpenDropdown(null);
      }
    };

    if (openDropdown) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [openDropdown]);

  // Handle keyboard events inside a dropdown
  const handleDropdownKeyDown = (
    e: KeyboardEvent<HTMLDivElement>,
    sectionLabel: string
  ) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpenDropdown(null);
      triggerRefs.current[sectionLabel]?.focus();
      return;
    }

    const items = itemRefs.current[sectionLabel] ?? [];
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const currentIdx = items.findIndex((el) => el === document.activeElement);
      const nextIdx = currentIdx === -1 || currentIdx >= items.length - 1 ? 0 : currentIdx + 1;
      items[nextIdx]?.focus();
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      const currentIdx = items.findIndex((el) => el === document.activeElement);
      const prevIdx = currentIdx <= 0 ? items.length - 1 : currentIdx - 1;
      items[prevIdx]?.focus();
      return;
    }
  };

  const toggleMobileSection = (label: string) => {
    setMobileOpenSections((prev) => ({
      ...prev,
      [label]: !prev[label],
    }));
  };

  const handleStart = () => {
    if (onStart) onStart();
    else window.location.href = "/#/editor";
  };

  const handlePricing = () => {
    if (onPricing) onPricing();
    else window.location.href = "/pricing";
  };

  const handleLogin = () => {
    setAuthError(null);
    if (onLogin) onLogin();
    else setAuthModal("login");
  };

  const handleSignup = () => {
    setAuthError(null);
    if (onSignup) onSignup();
    else setAuthModal("signup");
  };

  const handleProjects = () => {
    if (onProjects) onProjects();
    else window.location.href = "/#/projects";
  };

  const handleSettings = () => {
    if (onSettings) onSettings();
    else window.location.href = "/#/settings";
  };

  const handleSignOut = async () => {
    if (onSignOut) {
      onSignOut();
    } else {
      await session.signOut();
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/88 backdrop-blur-xl transition-colors">
      <div className="mx-auto flex h-[68px] max-w-[1320px] items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
        {/* Logo */}
        <div className="shrink-0">
          {isOnline ? (
            <Link
              href="/"
              className="hover:opacity-90 inline-block focus-visible:outline-2 focus-visible:outline-ring rounded-sm"
            >
              <Logo compact />
            </Link>
          ) : (
            <a
              href="/"
              className="hover:opacity-90 inline-block focus-visible:outline-2 focus-visible:outline-ring rounded-sm"
            >
              <Logo compact />
            </a>
          )}
        </div>

        {/* Desktop Floating Pill Navigation */}
        <nav
          ref={navContainerRef}
          aria-label="Main navigation"
          className="hidden lg:flex items-center gap-0.5 rounded-full border border-border bg-muted/85 p-1 shadow-2xs shrink-0"
        >
          {visibleNavItems.map((item) => {
            if (item.children) {
              const active = isActive(pathname, item.label);
              const isOpen = openDropdown === item.label;
              const isQuranMenu = item.label === "Quran";
              const isAdhkarMenu = item.label === "Adhkar";
              const megaWidth = isQuranMenu
                ? "w-[min(640px,calc(100vw-2rem))] -translate-x-1/2 left-1/2"
                : isAdhkarMenu
                  ? "w-[min(520px,calc(100vw-2rem))] -translate-x-1/2 left-1/2"
                  : "w-72 left-0";

              return (
                <div
                  key={item.label}
                  className="relative"
                  onKeyDown={(e) => handleDropdownKeyDown(e, item.label)}
                >
                  <button
                    ref={(el) => {
                      triggerRefs.current[item.label] = el;
                    }}
                    type="button"
                    data-tour={item.label === "Quran" ? "nav-quran" : item.label === "Adhkar" ? "nav-adhkar" : item.label === "Learn" ? "nav-learn" : undefined}
                    aria-haspopup="menu"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setOpenDropdown((prev) => (prev === item.label ? null : item.label))
                    }
                    className={pillClass(active || isOpen)}
                  >
                    <span>{item.label}</span>
                    <ChevronDown
                      size={13}
                      className={`transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {isOpen && (
                    <div
                      role="menu"
                      aria-label={`${item.label} navigation`}
                      className={`surface-elevated absolute top-full mt-2.5 overflow-hidden rounded-3xl z-50 animate-in fade-in slide-in-from-top-1 duration-150 ${megaWidth}`}
                    >
                      {isQuranMenu || isAdhkarMenu ? (
                        <div className="grid grid-cols-12">
                          <Link
                            href={isQuranMenu ? "/mushaf" : "/adhkar/morning"}
                            onClick={() => setOpenDropdown(null)}
                            className={`group relative flex flex-col justify-end overflow-hidden bg-[#0c1329] p-4 text-left text-white ${
                              isQuranMenu ? "col-span-4" : "col-span-5"
                            }`}
                          >
                            <img
                              src={
                                isQuranMenu
                                  ? REDESIGN_PHOTOS.mushafRehal
                                  : REDESIGN_PHOTOS.courtyardMorning
                              }
                              alt={
                                isQuranMenu
                                  ? "Open Quran Mushaf on carved wooden rehal"
                                  : "Morning sunlit mosque courtyard"
                              }
                              loading="lazy"
                              decoding="async"
                              className="absolute inset-0 h-full w-full object-cover opacity-80 transition-transform duration-500 group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#0c1329] via-[#0c1329]/45 to-transparent" />
                            <div className="relative z-10 space-y-1">
                              <span className="font-mono-meta text-[9px] font-bold uppercase tracking-widest text-[#4cd68a]">
                                {isQuranMenu ? "604 PAGES" : "HISN AL-MUSLIM"}
                              </span>
                              <p className="text-sm font-extrabold leading-tight text-white">
                                {isQuranMenu ? "Madani Mushaf Spread" : "Morning & Evening Adhkar"}
                              </p>
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#eef2fb]">
                                Open now <ArrowRight className="h-3 w-3" aria-hidden="true" />
                              </span>
                            </div>
                          </Link>

                          <div
                            className={`p-2.5 ${
                              isQuranMenu ? "col-span-8 grid grid-cols-2 gap-1" : "col-span-7 space-y-0.5"
                            }`}
                          >
                            {item.children.map((child, idx) => {
                              const childActive = isActive(pathname, child.href);
                              const targetHref = resolveNavHref(child.href);
                              const linkProps = {
                                "data-tour":
                                  child.href === "/listen"
                                    ? "nav-listen"
                                    : child.href === "/quran/bookmarks"
                                      ? "nav-bookmarks"
                                      : undefined,
                                ref: (el: HTMLAnchorElement | null) => {
                                  if (!itemRefs.current[item.label]) {
                                    itemRefs.current[item.label] = [];
                                  }
                                  itemRefs.current[item.label][idx] = el;
                                },
                                role: "menuitem" as const,
                                "aria-current": childActive ? ("page" as const) : undefined,
                                onClick: () => setOpenDropdown(null),
                                className: `flex items-start gap-2.5 rounded-xl p-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                                  childActive
                                    ? "bg-muted text-primary font-semibold"
                                    : "hover:bg-muted text-foreground"
                                }`,
                              };
                              const inner = (
                                <>
                                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[color-mix(in_srgb,var(--brand-primary)_14%,transparent)] text-primary">
                                    {renderNavIcon(child.icon)}
                                  </span>
                                  <div className="min-w-0 flex flex-col">
                                    <span className="text-xs font-bold leading-snug">
                                      {child.label}
                                    </span>
                                    <span className="text-[11px] text-muted-foreground mt-0.5 font-normal line-clamp-1">
                                      {child.description}
                                    </span>
                                  </div>
                                </>
                              );
                              return isOnline ? (
                                <Link key={child.href} href={targetHref} {...linkProps}>
                                  {inner}
                                </Link>
                              ) : (
                                <a key={child.href} href={targetHref} {...linkProps}>
                                  {inner}
                                </a>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div className="p-2">
                          {item.children.map((child, idx) => {
                            const childActive = isActive(pathname, child.href);
                            const targetHref = resolveNavHref(child.href);
                            const linkProps = {
                              ref: (el: HTMLAnchorElement | null) => {
                                if (!itemRefs.current[item.label]) {
                                  itemRefs.current[item.label] = [];
                                }
                                itemRefs.current[item.label][idx] = el;
                              },
                              role: "menuitem" as const,
                              "aria-current": childActive ? ("page" as const) : undefined,
                              onClick: () => setOpenDropdown(null),
                              className: `flex items-start gap-3 rounded-xl p-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                                childActive
                                  ? "bg-muted text-primary font-semibold"
                                  : "hover:bg-muted text-foreground"
                              }`,
                            };
                            const inner = (
                              <>
                                <span className="mt-0.5 text-primary shrink-0">
                                  {renderNavIcon(child.icon)}
                                </span>
                                <div className="flex flex-col">
                                  <span className="text-xs lg:text-sm font-semibold leading-none">
                                    {child.label}
                                  </span>
                                  <span className="text-[11px] text-muted-foreground mt-1 font-normal">
                                    {child.description}
                                  </span>
                                </div>
                              </>
                            );
                            return isOnline ? (
                              <Link key={child.href} href={targetHref} {...linkProps}>
                                {inner}
                              </Link>
                            ) : (
                              <a key={child.href} href={targetHref} {...linkProps}>
                                {inner}
                              </a>
                            );
                          })}
                          {item.label === "Learn" && (
                            <>
                              <div className="border-t border-border/60 mt-1.5 pt-1.5 px-2 pb-1">
                                <span className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider block mb-1">
                                  Guide Topics
                                </span>
                                <div className="grid grid-cols-2 gap-1 text-[11px]">
                                  <Link
                                    href="/guide#today"
                                    onClick={() => setOpenDropdown(null)}
                                    className="rounded px-1.5 py-1 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                  >
                                    Daily Routine
                                  </Link>
                                  <Link
                                    href="/guide#read"
                                    onClick={() => setOpenDropdown(null)}
                                    className="rounded px-1.5 py-1 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                  >
                                    Read Quran
                                  </Link>
                                  <Link
                                    href="/guide#mushaf"
                                    onClick={() => setOpenDropdown(null)}
                                    className="rounded px-1.5 py-1 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                  >
                                    Mushaf View
                                  </Link>
                                  <Link
                                    href="/guide#planner"
                                    onClick={() => setOpenDropdown(null)}
                                    className="rounded px-1.5 py-1 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                  >
                                    Hifz Planner
                                  </Link>
                                  <Link
                                    href="/guide#listen"
                                    onClick={() => setOpenDropdown(null)}
                                    className="rounded px-1.5 py-1 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                  >
                                    Listen Guide
                                  </Link>
                                  <Link
                                    href="/guide#adhkar"
                                    onClick={() => setOpenDropdown(null)}
                                    className="rounded px-1.5 py-1 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                  >
                                    Daily Adhkar
                                  </Link>
                                  <Link
                                    href="/guide#blog"
                                    onClick={() => setOpenDropdown(null)}
                                    className="rounded px-1.5 py-1 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                  >
                                    Journal &amp; Guides
                                  </Link>
                                  <Link
                                    href="/guide#editor"
                                    onClick={() => setOpenDropdown(null)}
                                    className="rounded px-1.5 py-1 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                  >
                                    Caption Editor
                                  </Link>
                                  <Link
                                    href="/guide#troubleshooting"
                                    onClick={() => setOpenDropdown(null)}
                                    className="rounded px-1.5 py-1 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                  >
                                    Troubleshooting
                                  </Link>
                                </div>
                              </div>
                              <div className="border-t border-border/60 mt-1 pt-1">
                                <ToursMenu buttonVariant="nav" onSelectTour={() => setOpenDropdown(null)} />
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            }

            const active = isActive(pathname, item.href || "/");
            if (item.label === "Pricing" && onPricing) {
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={handlePricing}
                  className={pillClass(active)}
                  aria-current={active ? "page" : undefined}
                >
                  {item.label}
                </button>
              );
            }

            const topHref = resolveNavHref(item.href || "/");
            const topInner = (
              <>
                {item.href === "/ramadan" && (
                  <span className="relative flex h-2 w-2" aria-hidden="true">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#2ebd6e] opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-[#2ebd6e]" />
                  </span>
                )}
                {item.label}
              </>
            );
            return isOnline ? (
              <Link
                key={item.label}
                href={topHref}
                className={pillClass(active)}
                aria-current={active ? "page" : undefined}
              >
                {topInner}
              </Link>
            ) : (
              <a
                key={item.label}
                href={topHref}
                className={pillClass(active)}
                aria-current={active ? "page" : undefined}
              >
                {topInner}
              </a>
            );
          })}
        </nav>

        {/* Action Controls, Donate & Theme Toggle */}
        <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0 min-w-0">
          <Link
            href="/donate"
            className="hidden sm:inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border border-primary/30 bg-primary/10 text-primary px-2.5 xl:px-3.5 py-1.5 text-xs font-bold hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-ring transition-colors"
          >
            <Heart size={13} aria-hidden="true" />
            <span>Donate</span>
          </Link>

          <div className="hidden sm:block lg:hidden xl:block shrink-0">
            <PrayerTimesHeaderChip />
          </div>

          <div className="shrink-0">
            <ThemeToggle
              dark={dark}
              toggle={toggleTheme}
              themeMode={themeHook.themeMode}
              setThemeMode={themeHook.setThemeMode}
            />
          </div>

          {/* Auth buttons / Account menu */}
          <div data-tour="header-auth" className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {!activeUser ? (
              <>
                <button
                  type="button"
                  onClick={handleLogin}
                  aria-label="Account"
                  className="grid size-9 place-items-center rounded-full border border-border hover:bg-muted text-foreground sm:hidden focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <UserRound size={17} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={handleLogin}
                  className="hidden whitespace-nowrap shrink-0 text-xs font-semibold hover:text-primary sm:block focus-visible:outline-2 focus-visible:outline-ring rounded-full px-2.5 py-1.5"
                >
                  Log in
                </button>

                <button
                  type="button"
                  onClick={handleSignup}
                  className="hidden whitespace-nowrap shrink-0 rounded-full bg-foreground text-background px-3 py-1.5 text-xs font-bold hover:opacity-90 sm:inline-flex focus-visible:outline-2 focus-visible:outline-ring transition-opacity"
                >
                  Sign up
                </button>
              </>
            ) : (
              <AccountMenu
                user={activeUser}
                onLogin={handleLogin}
                onProjects={handleProjects}
                onSettings={handleSettings}
                onSignOut={handleSignOut}
              />
            )}
          </div>

          {/* Mobile Menu Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((open) => !open)}
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation"
            className="grid size-9 place-items-center rounded-full border border-border hover:bg-muted lg:hidden shrink-0 focus-visible:outline-2 focus-visible:outline-ring"
          >
            {mobileMenuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <nav
          id="mobile-navigation"
          aria-label="Main navigation"
          className="border-t border-border bg-card px-5 py-3 lg:hidden"
        >
          <div className="mx-auto flex max-w-6xl flex-col">
            {/* Mobile-only Prayer Times chip / countdown banner */}
            <div className="sm:hidden mb-2.5 pb-2.5 border-b border-border/60 flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Prayer Times</span>
              <PrayerTimesHeaderChip />
            </div>

            {visibleNavItems.map((item) => {
              if (item.children) {
                const active = isActive(pathname, item.label);
                const isOpen = !!mobileOpenSections[item.label];

                return (
                  <div key={item.label} className="flex flex-col border-b border-border/50 py-1">
                    <button
                      type="button"
                      onClick={() => toggleMobileSection(item.label)}
                      className={`flex w-full items-center justify-between rounded-sm px-3 py-2 text-left text-sm font-medium hover:bg-muted ${
                        active ? "text-primary font-semibold" : ""
                      }`}
                      aria-expanded={isOpen}
                    >
                      <span>{item.label}</span>
                      <ChevronDown
                        size={16}
                        className={`transition-transform duration-200 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    {isOpen && (
                      <div className="flex flex-col pl-4 pr-1 py-1 space-y-1">
                        {item.children.map((child) => {
                          const childActive = isActive(pathname, child.href);
                          const targetHref = resolveNavHref(child.href);
                          const cls = `flex items-start gap-2.5 rounded-sm px-3 py-2 text-sm hover:bg-muted ${
                            childActive ? "text-primary font-semibold bg-muted" : "text-foreground"
                          }`;
                          const inner = (
                            <>
                              <span className="mt-0.5 text-muted-foreground shrink-0">
                                {renderNavIcon(child.icon)}
                              </span>
                              <div className="flex flex-col">
                                <span className="font-medium text-xs sm:text-sm">{child.label}</span>
                                <span className="text-[11px] text-muted-foreground font-normal">
                                  {child.description}
                                </span>
                              </div>
                            </>
                          );

                          return isOnline ? (
                            <Link
                              key={child.href}
                              href={targetHref}
                              onClick={closeMobileMenu}
                              aria-current={childActive ? "page" : undefined}
                              className={cls}
                            >
                              {inner}
                            </Link>
                          ) : (
                            <a
                              key={child.href}
                              href={targetHref}
                              onClick={closeMobileMenu}
                              aria-current={childActive ? "page" : undefined}
                              className={cls}
                            >
                              {inner}
                            </a>
                          );
                        })}

                        {item.label === "Learn" && (
                          <div className="pt-2 mt-1 border-t border-border/60 px-3 pb-1">
                            <span className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider block mb-1.5">
                              Guide Topics
                            </span>
                            <div className="grid grid-cols-2 gap-1.5 text-xs">
                              <Link
                                href="/guide#today"
                                onClick={closeMobileMenu}
                                className="rounded px-2 py-1.5 text-muted-foreground hover:text-foreground hover:bg-muted"
                              >
                                Daily Routine
                              </Link>
                              <Link
                                href="/guide#read"
                                onClick={closeMobileMenu}
                                className="rounded px-2 py-1.5 text-muted-foreground hover:text-foreground hover:bg-muted"
                              >
                                Read Quran
                              </Link>
                              <Link
                                href="/guide#mushaf"
                                onClick={closeMobileMenu}
                                className="rounded px-2 py-1.5 text-muted-foreground hover:text-foreground hover:bg-muted"
                              >
                                Mushaf View
                              </Link>
                              <Link
                                href="/guide#planner"
                                onClick={closeMobileMenu}
                                className="rounded px-2 py-1.5 text-muted-foreground hover:text-foreground hover:bg-muted"
                              >
                                Hifz Planner
                              </Link>
                              <Link
                                href="/guide#listen"
                                onClick={closeMobileMenu}
                                className="rounded px-2 py-1.5 text-muted-foreground hover:text-foreground hover:bg-muted"
                              >
                                Listen Guide
                              </Link>
                              <Link
                                href="/guide#adhkar"
                                onClick={closeMobileMenu}
                                className="rounded px-2 py-1.5 text-muted-foreground hover:text-foreground hover:bg-muted"
                              >
                                Daily Adhkar
                              </Link>
                              <Link
                                href="/guide#blog"
                                onClick={closeMobileMenu}
                                className="rounded px-2 py-1.5 text-muted-foreground hover:text-foreground hover:bg-muted"
                              >
                                Journal &amp; Guides
                              </Link>
                              <Link
                                href="/guide#editor"
                                onClick={closeMobileMenu}
                                className="rounded px-2 py-1.5 text-muted-foreground hover:text-foreground hover:bg-muted"
                              >
                                Caption Editor
                              </Link>
                              <Link
                                href="/guide#troubleshooting"
                                onClick={closeMobileMenu}
                                className="rounded px-2 py-1.5 text-muted-foreground hover:text-foreground hover:bg-muted"
                              >
                                Troubleshooting
                              </Link>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              }

              const active = isActive(pathname, item.href || "/");
              if (item.label === "Pricing" && onPricing) {
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      closeMobileMenu();
                      handlePricing();
                    }}
                    className={`rounded-sm px-3 py-3 text-left text-sm font-medium hover:bg-muted ${
                      active ? "text-primary font-semibold" : ""
                    }`}
                    aria-current={active ? "page" : undefined}
                  >
                    {item.label}
                  </button>
                );
              }
              const mobileHref = resolveNavHref(item.href || "/");
              const mobileCls = `rounded-sm px-3 py-3 text-sm font-medium hover:bg-muted ${
                active ? "text-primary font-semibold" : ""
              }`;
              return isOnline ? (
                <Link
                  key={item.label}
                  href={mobileHref}
                  onClick={closeMobileMenu}
                  className={mobileCls}
                  aria-current={active ? "page" : undefined}
                >
                  {item.label}
                </Link>
              ) : (
                <a
                  key={item.label}
                  href={mobileHref}
                  onClick={closeMobileMenu}
                  className={mobileCls}
                  aria-current={active ? "page" : undefined}
                >
                  {item.label}
                </a>
              );
            })}

            <Link
              href="/donate"
              onClick={closeMobileMenu}
              className="my-1.5 rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:opacity-90 flex items-center justify-between"
            >
              <span className="inline-flex items-center gap-2">
                <Heart size={15} aria-hidden="true" />
                Donate
              </span>
              <span className="text-xs font-normal opacity-90">Support Aayah Studio →</span>
            </Link>

            <div className="border-t border-border/50 py-2 space-y-1">
              <ToursMenu buttonVariant="button" label="Interactive Tours" className="w-full" onSelectTour={closeMobileMenu} />
              <InstallAppButton variant="menu-item" />
            </div>
          </div>
        </nav>
      )}

      {authModal && (
        <AuthDialog
          mode={authModal}
          initialError={authError ?? session.inactivityNotice}
          onClose={() => {
            setAuthModal(null);
            setAuthError(null);
            session.clearInactivityNotice();
          }}
          onAuthed={(u) => {
            session.setUser(u);
            session.refresh();
            setAuthModal(null);
            setAuthError(null);
          }}
        />
      )}
    </header>
  );
}
