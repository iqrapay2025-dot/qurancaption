"use client";

import React, { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  BarChart3,
  BookOpen,
  LayoutGrid,
  Moon,
  Settings,
} from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SocialLinks } from "@/components/SocialLinks";
import { useSession } from "@/lib/app/client";
import type { AuthMode } from "@/components/AuthDialog";

const AuthDialog = dynamic(() => import("@/components/AuthDialog"), { ssr: false });

interface PlannerShellProps {
  activeTab: "today" | "progress" | "settings" | "setup";
  children: React.ReactNode;
  sabaqStartPage?: number;
}

export function PlannerShell({
  activeTab,
  children,
  sabaqStartPage = 1,
}: PlannerShellProps) {
  const { user, ready, refresh, setUser } = useSession();
  const [authModal, setAuthModal] = useState<AuthMode | null>(null);

  const navItems: Array<{
    key: "today" | "progress" | "settings";
    href: string;
    label: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
  }> = [
    { key: "today", href: "/planner", label: "Dashboard", icon: LayoutGrid },
    { key: "progress", href: "/planner/progress", label: "Progress & Grid", icon: BarChart3 },
    { key: "settings", href: "/planner/settings", label: "Pace & Settings", icon: Settings },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <SiteHeader />

      {/* Cohesive Planner Workspace Sub-Navigation */}
      <div className="border-b border-border bg-card/80 backdrop-blur-xs">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1.5 shrink-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.key;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  data-tour={
                    item.key === "progress"
                      ? "planner-progress-link"
                      : item.key === "settings"
                        ? "planner-settings-link"
                        : undefined
                  }
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    isActive
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
                  }`}
                >
                  <Icon size={14} aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}

            <Link
              href={`/mushaf/${sabaqStartPage}`}
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors whitespace-nowrap"
            >
              <BookOpen size={14} aria-hidden="true" />
              <span>Open Mushaf</span>
            </Link>
          </div>

          <Link
            href="/ramadan"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold text-foreground hover:border-primary/40 hover:text-primary transition-colors shrink-0"
          >
            <Moon size={13} className="text-primary" aria-hidden="true" />
            <span>Ramadan Hub</span>
          </Link>
        </div>
      </div>

      {/* Main Content Workspace */}
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-10">
        {ready && !user ? (
          <div className="w-full flex items-center justify-center py-6 sm:py-12 animate-fade-in">
            <div className="max-w-md w-full rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-xl text-center space-y-6">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto border border-primary/20">
                <BookOpen size={30} />
              </div>
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-bold">
                  Sign-up Required
                </span>
                <h2 className="font-display text-2xl font-bold text-foreground">
                  Hifz &amp; Muraja&apos;ah Planner
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                  Create an account or sign in to organize your Quran memorization, track daily
                  Sabaq, Sabqi, and Manzil, and save your 604-page progress securely.
                </p>
              </div>

              <div className="bg-muted/40 rounded-2xl p-4 text-left border border-border space-y-2 text-xs text-foreground/90">
                <div className="flex items-center gap-2 font-medium">
                  <span className="text-primary font-bold">✓</span>
                  <span>Daily Sabaq, Sabqi, and Manzil schedules</span>
                </div>
                <div className="flex items-center gap-2 font-medium">
                  <span className="text-primary font-bold">✓</span>
                  <span>Interactive 604-page Madani Mushaf progress matrix</span>
                </div>
                <div className="flex items-center gap-2 font-medium">
                  <span className="text-primary font-bold">✓</span>
                  <span>Spaced repetition &amp; automated pace estimates</span>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setAuthModal("signup")}
                  className="w-full py-3 px-4 rounded-xl bg-primary hover:opacity-95 text-primary-foreground font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  Create Free Account to Access
                </button>
                <button
                  type="button"
                  onClick={() => setAuthModal("login")}
                  className="w-full py-2.5 px-4 rounded-xl border border-border bg-background hover:bg-muted text-foreground font-semibold text-xs transition-colors cursor-pointer"
                >
                  Already have an account? Log in
                </button>
              </div>
            </div>
          </div>
        ) : (
          children
        )}
      </main>

      <footer className="hidden md:block border-t border-border/60 bg-card/40 py-6 px-4 text-xs text-muted-foreground">
        <div className="mx-auto max-w-7xl flex items-center justify-between gap-3">
          <span>Aayah Studio · Hifz &amp; Muraja&apos;ah Planner</span>
          <SocialLinks variant="default" />
        </div>
      </footer>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-card/95 backdrop-blur-md border-t border-border py-2 px-3 flex items-center justify-around shadow-lg"
      >
        <Link
          href="/planner"
          className={`flex flex-col items-center gap-0.5 text-xs ${
            activeTab === "today" ? "font-bold text-primary" : "text-muted-foreground"
          }`}
        >
          <LayoutGrid size={18} />
          <span className="text-[10px]">Today</span>
        </Link>

        <Link
          href={`/mushaf/${sabaqStartPage}`}
          className="flex flex-col items-center gap-0.5 text-xs text-muted-foreground"
        >
          <BookOpen size={18} />
          <span className="text-[10px]">Mushaf</span>
        </Link>

        <Link
          href="/planner/progress"
          className={`flex flex-col items-center gap-0.5 text-xs ${
            activeTab === "progress" ? "font-bold text-primary" : "text-muted-foreground"
          }`}
        >
          <BarChart3 size={18} />
          <span className="text-[10px]">Progress</span>
        </Link>

        <Link
          href="/planner/settings"
          className={`flex flex-col items-center gap-0.5 text-xs ${
            activeTab === "settings" ? "font-bold text-primary" : "text-muted-foreground"
          }`}
        >
          <Settings size={18} />
          <span className="text-[10px]">Settings</span>
        </Link>
      </nav>

      {/* In-place Authentication Dialog */}
      {authModal && (
        <AuthDialog
          mode={authModal}
          reason={
            authModal === "signup"
              ? "Sign up to access your personal Quran memorization and revision schedule."
              : undefined
          }
          onClose={() => setAuthModal(null)}
          onAuthed={(u) => {
            setUser(u);
            refresh();
            setAuthModal(null);
          }}
        />
      )}
    </div>
  );
}
