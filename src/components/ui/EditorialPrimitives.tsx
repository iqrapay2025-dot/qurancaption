"use client";

import React, { useState } from "react";
import { Pause, Play } from "lucide-react";

/**
 * 8-Point Islamic Rub el Hizb Geometric Seal Badge
 * Rendered in Aayah Studio's emerald / deep navy brand palette.
 */
export const SealBadge: React.FC<{
  children: React.ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  tone?: "emerald" | "navy" | "muted" | "white" | "surface";
  className?: string;
}> = ({ children, size = "md", tone = "emerald", className = "" }) => {
  const dims = {
    sm: "h-10 w-10",
    md: "h-12 w-12",
    lg: "h-20 w-20",
    xl: "h-24 w-24",
  }[size];

  const fillColor = {
    emerald: "var(--brand-primary)",
    navy: "#14183a",
    muted: "var(--bg-secondary)",
    white: "#ffffff",
    surface: "var(--card)",
  }[tone];

  const iconColor = {
    emerald: "text-white",
    navy: "text-[#4cd68a]",
    muted: "text-[var(--brand-primary)]",
    white: "text-[#14183a]",
    surface: "text-primary",
  }[tone];

  return (
    <div className={`relative inline-flex shrink-0 items-center justify-center ${dims} ${className}`}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden="true">
        {tone === "surface" && (
          <>
            <rect
              x="16"
              y="16"
              width="68"
              height="68"
              rx="10"
              fill="none"
              stroke="var(--border)"
              strokeWidth="2.5"
            />
            <rect
              x="16"
              y="16"
              width="68"
              height="68"
              rx="10"
              fill="none"
              stroke="var(--border)"
              strokeWidth="2.5"
              transform="rotate(45 50 50)"
            />
          </>
        )}
        <rect x="16" y="16" width="68" height="68" rx="10" fill={fillColor} />
        <rect
          x="16"
          y="16"
          width="68"
          height="68"
          rx="10"
          fill={fillColor}
          transform="rotate(45 50 50)"
        />
        {tone === "surface" && (
          <circle
            cx="50"
            cy="50"
            r="26"
            fill="none"
            stroke="var(--primary)"
            strokeOpacity="0.22"
            strokeWidth="1.5"
          />
        )}
      </svg>
      <span className={`relative z-10 flex items-center justify-center ${iconColor}`}>{children}</span>
    </div>
  );
};

export const EditorialEyebrow: React.FC<{
  children: React.ReactNode;
  darkSurface?: boolean;
  className?: string;
}> = ({ children, darkSurface = false, className = "" }) => (
  <p
    className={`font-mono-meta inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] ${
      darkSurface ? "text-[#4cd68a]" : "text-[var(--brand-primary)]"
    } ${className}`}
  >
    <span
      className={`h-1.5 w-1.5 rounded-full ${darkSurface ? "bg-[#2ebd6e]" : "bg-[var(--brand-primary)]"}`}
    />
    {children}
  </p>
);

const MARQUEE_ITEMS = [
  { label: "114 UTHMANI SURAHS", sub: "KFGQPC / Tanzil" },
  { label: "604-PAGE MADANI MUSHAF", sub: "Page-by-Page Reader" },
  { label: "CAPTION STUDIO 4K", sub: "9:16 • 16:9 • 1:1" },
  { label: "RAMADAN HUB", sub: "Suhoor • Iftar • Khatam" },
  { label: "HISN AL-MUSLIM ADHKAR", sub: "Sahih & Hasan Graded" },
  { label: "OFFLINE DOWNLOADS", sub: "Zero-Data Reading" },
  { label: "OPEN ACCESS WORSHIP", sub: "No Sign-Up Wall" },
];

export const EditorialMarquee: React.FC<{ className?: string }> = ({ className = "" }) => {
  const [paused, setPaused] = useState(false);

  return (
    <div
      className={`editorial-marquee-wrap w-full border-y border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-primary)] ${
        paused ? "is-paused" : ""
      } ${className}`}
    >
      <div className="mx-auto flex max-w-[1360px] items-center gap-6 px-4 py-3.5 sm:px-6 lg:px-8">
        <div className="flex shrink-0 items-center gap-2">
          <span className="font-mono-meta text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--text-muted)]">
            PLATFORM STANDARD
          </span>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Resume marquee" : "Pause marquee"}
            className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] transition hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)]"
          >
            {paused ? <Play className="ml-0.5 h-3 w-3" /> : <Pause className="h-3 w-3" />}
          </button>
        </div>

        <div className="editorial-marquee-window min-w-0 flex-1 overflow-hidden">
          <div className="editorial-marquee-track">
            {[0, 1].map((dup) => (
              <ul
                key={dup}
                aria-hidden={dup === 1}
                className="flex shrink-0 items-center gap-12 pr-12"
              >
                {MARQUEE_ITEMS.map((item) => (
                  <li key={`${dup}-${item.label}`} className="flex items-baseline gap-2.5 whitespace-nowrap">
                    <span className="text-sm font-extrabold tracking-tight text-[var(--text-primary)]">
                      {item.label}
                    </span>
                    <span className="font-mono-meta text-[11px] font-semibold text-[var(--brand-primary)]">
                      {item.sub}
                    </span>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
