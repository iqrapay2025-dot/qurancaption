"use client";

import React, { useId, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, Moon } from "lucide-react";

export interface KpiQuadItem {
  label: string;
  value: string | number;
  subValue?: string;
  delta?: string;
  tone?: "positive" | "attention" | "neutral";
  icon: React.ComponentType<{ size?: number; className?: string }>;
}

/**
 * Clean 2x2 hairline-divided KPI block matching Aayah Studio's White / Emerald / Deep Navy palette.
 */
export function KpiQuadCard({
  title,
  items,
  className = "",
}: {
  title?: string;
  items: KpiQuadItem[];
  className?: string;
}) {
  return (
    <section
      aria-label={title ?? "Key metrics"}
      className={`rounded-2xl border border-border bg-card shadow-xs overflow-hidden flex flex-col ${className}`}
    >
      {title && (
        <div className="px-4 py-2.5 border-b border-border/70 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {title}
          </span>
        </div>
      )}
      <div className="grid grid-cols-2 flex-1 divide-x divide-y divide-border/70">
        {items.slice(0, 4).map((item, idx) => {
          const Icon = item.icon;
          const tone = item.tone ?? "neutral";
          const iconBg =
            tone === "attention"
              ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
              : tone === "positive"
                ? "bg-primary/10 text-primary"
                : "bg-muted text-foreground/80";

          const deltaClass =
            tone === "attention"
              ? "text-amber-700 dark:text-amber-300 bg-amber-500/10"
              : tone === "positive"
                ? "text-primary bg-primary/10"
                : "text-muted-foreground bg-muted/70";

          return (
            <div
              key={`${item.label}-${idx}`}
              className="p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 min-w-0"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] sm:text-xs font-medium text-muted-foreground leading-snug">
                  {item.label}
                </span>
                <span
                  className={`grid size-7 shrink-0 place-items-center rounded-lg ${iconBg}`}
                >
                  <Icon size={14} aria-hidden="true" />
                </span>
              </div>

              <div className="space-y-1.5 min-w-0">
                <div className="flex items-baseline gap-1.5 flex-wrap">
                  <span className="font-mono text-2xl sm:text-[26px] font-extrabold tracking-tight tabular-nums text-foreground leading-none">
                    {item.value}
                  </span>
                  {item.subValue && (
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      {item.subValue}
                    </span>
                  )}
                </div>

                {item.delta && (
                  <div className="pt-0.5">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold leading-tight ${deltaClass}`}
                    >
                      {item.delta}
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export interface HeatmapCell {
  id: string | number;
  label: string;
  level: 0 | 1 | 2 | 3 | 4;
  detail: string;
  isToday?: boolean;
  isSpecial?: boolean;
  badge?: string;
}

const HEATMAP_LEVEL_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: "bg-muted/65 border-border/70 text-muted-foreground hover:border-primary/40",
  1: "bg-primary/20 border-primary/25 text-foreground hover:border-primary/50",
  2: "bg-primary/45 border-primary/40 text-foreground hover:border-primary/70",
  3: "bg-primary/75 border-primary/70 text-primary-foreground hover:border-primary",
  4: "bg-primary border-primary text-primary-foreground",
};

/**
 * Interactive emerald intensity heatmap grid for 30-day Ramadan or 28-day Hifz consistency.
 */
export function ActivityHeatmapCard({
  title,
  subtitle,
  cells,
  columns = 10,
  selectedId,
  onSelectCell,
  legendLabels = { low: "Less", high: "More" },
  footerAction,
  className = "",
}: {
  title: string;
  subtitle?: string;
  cells: HeatmapCell[];
  columns?: 6 | 7 | 10;
  selectedId?: string | number | null;
  onSelectCell?: (id: string | number) => void;
  legendLabels?: { low: string; high: string };
  footerAction?: React.ReactNode;
  className?: string;
}) {
  const [hoveredId, setHoveredId] = useState<string | number | null>(null);

  const activeCell = useMemo(() => {
    if (hoveredId !== null) {
      const h = cells.find((c) => c.id === hoveredId);
      if (h) return h;
    }
    if (selectedId !== null && selectedId !== undefined) {
      const s = cells.find((c) => c.id === selectedId);
      if (s) return s;
    }
    return cells.find((c) => c.isToday) ?? cells[0] ?? null;
  }, [cells, hoveredId, selectedId]);

  const gridColsClass =
    columns === 7
      ? "grid-cols-7"
      : columns === 6
        ? "grid-cols-6"
        : "grid-cols-5 sm:grid-cols-10";

  return (
    <section
      className={`rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-4 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="font-display text-sm sm:text-base font-bold text-foreground">
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-muted-foreground">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground shrink-0">
          <span>{legendLabels.low}</span>
          {([0, 1, 2, 3, 4] as const).map((lvl) => (
            <span
              key={lvl}
              className={`size-3 rounded-[4px] border ${HEATMAP_LEVEL_CLASSES[lvl]}`}
              aria-hidden="true"
            />
          ))}
          <span>{legendLabels.high}</span>
        </div>
      </div>

      <div className={`grid ${gridColsClass} gap-1.5 sm:gap-2`}>
        {cells.map((cell) => {
          const isSelected = selectedId !== null && selectedId !== undefined && cell.id === selectedId;
          return (
            <button
              key={cell.id}
              type="button"
              onMouseEnter={() => setHoveredId(cell.id)}
              onMouseLeave={() => setHoveredId(null)}
              onFocus={() => setHoveredId(cell.id)}
              onClick={() => onSelectCell?.(cell.id)}
              aria-label={cell.detail}
              aria-pressed={isSelected}
              className={`relative h-9 sm:h-10 rounded-lg border font-mono text-[11px] font-bold tabular-nums flex items-center justify-center transition-all cursor-pointer ${
                HEATMAP_LEVEL_CLASSES[cell.level]
              } ${
                isSelected
                  ? "ring-2 ring-foreground/80 ring-offset-1 ring-offset-card"
                  : cell.isToday
                    ? "ring-2 ring-primary/70 ring-offset-1 ring-offset-card"
                    : ""
              }`}
            >
              <span>{cell.label}</span>
              {cell.isSpecial && (
                <span
                  className={`absolute top-1 right-1 size-1.5 rounded-full ${
                    cell.level >= 3 ? "bg-primary-foreground" : "bg-primary"
                  }`}
                  aria-hidden="true"
                />
              )}
              {cell.badge && !cell.isSpecial && (
                <span className="sr-only">{cell.badge}</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3 text-xs">
        <div className="text-muted-foreground min-w-0 truncate">
          {activeCell ? (
            <span className="font-medium text-foreground">{activeCell.detail}</span>
          ) : (
            <span>Select a day to inspect worship details</span>
          )}
        </div>
        {footerAction && <div className="shrink-0">{footerAction}</div>}
      </div>
    </section>
  );
}

export interface TrendPoint {
  label: string;
  shortLabel?: string;
  value: number;
  target?: number;
  detail?: string;
}

/**
 * Zero-dependency pure-SVG smooth area line chart with dashed target line and interactive point inspection.
 */
export function PaceTrendChartCard({
  title,
  subtitle,
  points,
  unitLabel,
  tabs,
  activeTab,
  onTabChange,
  actionHref,
  actionLabel,
  emptyHint,
  compact = false,
  className = "",
}: {
  title: string;
  subtitle?: string;
  points: TrendPoint[];
  unitLabel: string;
  tabs?: Array<{ id: string; label: string }>;
  activeTab?: string;
  onTabChange?: (id: string) => void;
  actionHref?: string;
  actionLabel?: string;
  emptyHint?: string;
  compact?: boolean;
  className?: string;
}) {
  const gradientId = useId().replace(/:/g, "");
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const safePoints = points.length > 0 ? points : [{ label: "Today", shortLabel: "Today", value: 0 }];
  const maxVal = useMemo(() => {
    let m = 1;
    for (const p of safePoints) {
      if (p.value > m) m = p.value;
      if (typeof p.target === "number" && p.target > m) m = p.target;
    }
    return Math.ceil(m * 1.15);
  }, [safePoints]);

  const width = 600;
  const height = compact ? 150 : 185;
  const padLeft = 34;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const coords = useMemo(() => {
    const n = safePoints.length;
    return safePoints.map((pt, idx) => {
      const x = n === 1 ? padLeft + plotW / 2 : padLeft + (idx / (n - 1)) * plotW;
      const clampedVal = Math.max(0, pt.value);
      const y = padTop + plotH - (clampedVal / maxVal) * plotH;
      const targetY =
        typeof pt.target === "number"
          ? padTop + plotH - (Math.max(0, pt.target) / maxVal) * plotH
          : null;
      return { x, y, targetY, pt, idx };
    });
  }, [safePoints, maxVal, plotW, plotH]);

  const linePath = useMemo(() => {
    if (coords.length === 0) return "";
    if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
    let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const cpx = ((prev.x + curr.x) / 2).toFixed(1);
      d += ` C ${cpx} ${prev.y.toFixed(1)}, ${cpx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
    }
    return d;
  }, [coords]);

  const areaPath = useMemo(() => {
    if (!linePath || coords.length === 0) return "";
    const baselineY = (padTop + plotH).toFixed(1);
    const lastX = coords[coords.length - 1].x.toFixed(1);
    const firstX = coords[0].x.toFixed(1);
    return `${linePath} L ${lastX} ${baselineY} L ${firstX} ${baselineY} Z`;
  }, [linePath, coords, plotH]);

  const targetPath = useMemo(() => {
    const valid = coords.filter((c) => c.targetY !== null);
    if (valid.length < 2) return null;
    return valid
      .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${(c.targetY as number).toFixed(1)}`)
      .join(" ");
  }, [coords]);

  const activePoint =
    selectedIndex !== null && coords[selectedIndex]
      ? coords[selectedIndex]
      : coords.reduce((best, c) => (c.pt.value >= best.pt.value ? c : best), coords[0]);

  const allZero = safePoints.every((p) => p.value === 0);
  const tickStep = Math.max(1, Math.ceil(safePoints.length / 6));
  const yTicks = [0, Math.round(maxVal / 2), maxVal];

  return (
    <section
      className={`rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-3 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="font-display text-sm sm:text-base font-bold text-foreground">
            {title}
          </h3>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>

        {activePoint && (
          <div className="rounded-xl border border-border bg-background/80 px-3 py-1.5 text-right shrink-0">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {activePoint.pt.label}
            </div>
            <div className="font-mono text-xs font-bold tabular-nums text-primary">
              {activePoint.pt.value} {unitLabel}
              {typeof activePoint.pt.target === "number" && (
                <span className="text-muted-foreground font-normal ml-1.5">
                  · goal {activePoint.pt.target}
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto overflow-visible select-none"
          role="img"
          aria-label={title}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.24" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Y gridlines & labels */}
          {yTicks.map((tick) => {
            const y = padTop + plotH - (tick / maxVal) * plotH;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="currentColor"
                  className="text-border"
                  strokeWidth="1"
                  strokeDasharray={tick === 0 ? undefined : "3 4"}
                />
                <text
                  x={padLeft - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-muted-foreground text-[10px] font-mono tabular-nums"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Optional target pace line */}
          {targetPath && (
            <path
              d={targetPath}
              fill="none"
              stroke="currentColor"
              className="text-muted-foreground/60"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
          )}

          {/* Area fill */}
          {areaPath && (
            <path
              d={areaPath}
              fill={`url(#${gradientId})`}
              className="text-primary"
            />
          )}

          {/* Main curve */}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="currentColor"
              className="text-primary"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Interactive nodes */}
          {coords.map((c) => {
            const isActive = activePoint?.idx === c.idx;
            return (
              <g key={c.idx}>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isActive ? 5 : 3}
                  fill="currentColor"
                  className={isActive ? "text-primary" : "text-primary/80"}
                />
                {isActive && (
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={9}
                    fill="currentColor"
                    className="text-primary/20"
                  />
                )}
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={14}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setSelectedIndex(c.idx)}
                  onClick={() => setSelectedIndex(c.idx)}
                />
              </g>
            );
          })}

          {/* X-axis tick labels */}
          {coords.map((c, idx) => {
            const showLabel =
              idx === 0 || idx === coords.length - 1 || idx % tickStep === 0;
            if (!showLabel) return null;
            return (
              <text
                key={`x-${idx}`}
                x={c.x}
                y={height - 6}
                textAnchor={
                  idx === 0 ? "start" : idx === coords.length - 1 ? "end" : "middle"
                }
                className="fill-muted-foreground text-[10px] font-mono"
              >
                {c.pt.shortLabel ?? c.pt.label}
              </text>
            );
          })}
        </svg>
      </div>

      {allZero && emptyHint && (
        <p className="text-[11px] text-muted-foreground leading-relaxed">{emptyHint}</p>
      )}

      {(tabs || actionHref) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
          {tabs && tabs.length > 0 ? (
            <div className="inline-flex items-center rounded-xl border border-border bg-background p-0.5 text-[11px]">
              {tabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onTabChange?.(tab.id)}
                    className={`rounded-lg px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          ) : (
            <span />
          )}

          {actionHref && actionLabel && (
            <Link
              href={actionHref}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:border-primary/40 hover:text-primary transition-colors"
            >
              <span>{actionLabel}</span>
              <ArrowRight size={12} aria-hidden="true" />
            </Link>
          )}
        </div>
      )}
    </section>
  );
}

export interface DonutSegment {
  id: string;
  label: string;
  value: number;
  displayValue: string;
  dotClass: string;
  strokeClass: string;
  icon?: React.ComponentType<{ size?: number; className?: string }>;
}

/**
 * Lightweight pure-SVG donut breakdown card inspired by analytics device/portion breakdown rings.
 */
export function DonutBreakdownCard({
  title,
  subtitle,
  centerValue,
  centerLabel,
  segments,
  footer,
  className = "",
}: {
  title: string;
  subtitle?: string;
  centerValue: string;
  centerLabel: string;
  segments: DonutSegment[];
  footer?: React.ReactNode;
  className?: string;
}) {
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((sum, seg) => sum + Math.max(0, seg.value), 0);

  let cumulativeOffset = 0;

  return (
    <section
      className={`rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-4 ${className}`}
    >
      <div className="space-y-0.5">
        <h3 className="font-display text-sm sm:text-base font-bold text-foreground">
          {title}
        </h3>
        {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
      </div>

      <div className="relative mx-auto size-40 flex items-center justify-center">
        <svg viewBox="0 0 144 144" className="size-full -rotate-90" role="img" aria-label={title}>
          <circle
            cx="72"
            cy="72"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="14"
            className="text-muted/60"
          />

          {total > 0 &&
            segments.map((seg) => {
              const val = Math.max(0, seg.value);
              if (val === 0) return null;
              const segLen = (val / total) * circumference;
              const gap = segments.filter((s) => s.value > 0).length > 1 ? 3 : 0;
              const visibleLen = Math.max(1, segLen - gap);
              const dashArray = `${visibleLen.toFixed(2)} ${circumference.toFixed(2)}`;
              const dashOffset = -cumulativeOffset;
              cumulativeOffset += segLen;

              return (
                <circle
                  key={seg.id}
                  cx="72"
                  cy="72"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="14"
                  strokeLinecap="round"
                  strokeDasharray={dashArray}
                  strokeDashoffset={dashOffset}
                  className={`${seg.strokeClass} transition-all duration-500`}
                />
              );
            })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
          <span className="font-mono text-2xl font-extrabold tabular-nums text-foreground leading-none">
            {centerValue}
          </span>
          <span className="text-[11px] font-medium text-muted-foreground mt-1 leading-tight">
            {centerLabel}
          </span>
        </div>
      </div>

      <div className="space-y-2 border-t border-border/60 pt-3">
        {segments.map((seg) => {
          const Icon = seg.icon;
          return (
            <div key={seg.id} className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                {Icon ? (
                  <Icon size={13} className={seg.strokeClass} aria-hidden="true" />
                ) : (
                  <span className={`size-2.5 rounded-full shrink-0 ${seg.dotClass}`} />
                )}
                <span className="text-muted-foreground truncate">{seg.label}</span>
              </div>
              <span className="font-mono font-bold tabular-nums text-foreground shrink-0">
                {seg.displayValue}
              </span>
            </div>
          );
        })}
      </div>

      {footer && <div className="border-t border-border/60 pt-3">{footer}</div>}
    </section>
  );
}

/**
 * Calm, non-judgmental status or catch-up banner for shortfall guidance or gentle nudges.
 */
export function CoachGuidanceBanner({
  tone = "emerald",
  title,
  description,
  actions,
}: {
  tone?: "emerald" | "amber" | "navy";
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  const wrapperClass =
    tone === "amber"
      ? "border-amber-500/35 bg-amber-500/5"
      : tone === "navy"
        ? "border-[#263662] bg-[#0c1329] text-white"
        : "border-primary/30 bg-primary/5";

  const titleClass =
    tone === "amber"
      ? "text-amber-700 dark:text-amber-300"
      : tone === "navy"
        ? "text-[#4cd68a]"
        : "text-primary";

  const bodyClass = tone === "navy" ? "text-[#9aa6c4]" : "text-muted-foreground";

  return (
    <div
      className={`rounded-2xl border px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${wrapperClass}`}
    >
      <div className="space-y-0.5 min-w-0">
        <div className={`text-xs font-bold uppercase tracking-wider ${titleClass}`}>
          {title}
        </div>
        <p className={`text-xs sm:text-sm leading-relaxed ${bodyClass}`}>{description}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export interface RamadanCalendarDayItem {
  day: number;
  fasted: "yes" | "no" | "excused" | null;
  pagesRead: number;
  habitsDone: number;
  khatamCompleted?: boolean;
}

/**
 * Right-rail interactive 30-day Ramadan companion calendar inspired by companion forecast rails.
 */
export function RamadanCalendarRailCard({
  hijriYear,
  currentRamadanDay,
  selectedDay,
  onSelectDay,
  days,
}: {
  hijriYear: number;
  currentRamadanDay: number | null;
  selectedDay: number;
  onSelectDay: (day: number) => void;
  days: RamadanCalendarDayItem[];
}) {
  const activeItem = days.find((d) => d.day === selectedDay) ?? days[0];

  return (
    <section
      aria-label="Ramadan 30-day calendar"
      className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-gold">
            Ramadan {hijriYear} AH
          </span>
          <h3 className="font-display text-sm sm:text-base font-bold text-foreground">
            30-Day Calendar
          </h3>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
          <Moon size={11} aria-hidden="true" />
          {currentRamadanDay ? `Day ${currentRamadanDay}` : "Prepare"}
        </span>
      </div>

      <div className="grid grid-cols-6 gap-1.5">
        {days.map((item) => {
          const isSelected = item.day === selectedDay;
          const isToday = currentRamadanDay === item.day;
          const isOddLastTen = item.day >= 21 && item.day % 2 === 1;

          let bgClass =
            "border-border/80 bg-background/60 text-foreground hover:border-primary/40";
          if (isSelected) {
            bgClass = "border-primary bg-primary text-primary-foreground font-bold shadow-xs";
          } else if (item.fasted === "yes" || item.khatamCompleted) {
            bgClass = "border-primary/35 bg-primary/12 text-foreground font-semibold";
          } else if (item.fasted === "excused") {
            bgClass = "border-sky-500/40 bg-sky-500/10 text-foreground";
          } else if (item.fasted === "no") {
            bgClass = "border-amber-500/40 bg-amber-500/10 text-foreground";
          }

          return (
            <button
              key={item.day}
              type="button"
              onClick={() => onSelectDay(item.day)}
              aria-label={`Ramadan Day ${item.day}${isToday ? " (Today)" : ""}${isOddLastTen ? " · Odd Night" : ""}`}
              aria-pressed={isSelected}
              className={`relative h-9 rounded-lg border font-mono text-xs tabular-nums flex items-center justify-center transition-all cursor-pointer ${bgClass} ${
                isToday && !isSelected ? "ring-2 ring-primary/60" : ""
              }`}
            >
              <span>{item.day}</span>
              {isOddLastTen && (
                <span
                  className={`absolute top-1 right-1 size-1 rounded-full ${
                    isSelected ? "bg-primary-foreground" : "bg-primary"
                  }`}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      {activeItem && (
        <div className="rounded-xl border border-border/80 bg-background/70 p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-foreground">
              Day {activeItem.day}
              {activeItem.day >= 21 && activeItem.day % 2 === 1 ? " · Odd Night" : ""}
            </span>
            <span className="font-mono text-[11px] font-semibold text-primary">
              {activeItem.fasted === "yes"
                ? "Fasted"
                : activeItem.fasted === "excused"
                  ? "Excused"
                  : activeItem.fasted === "no"
                    ? "Missed"
                    : activeItem.khatamCompleted
                      ? "Khatam Done"
                      : "Not logged"}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono tabular-nums">
            <span>{activeItem.pagesRead} Quran pages</span>
            <span>{activeItem.habitsDone}/4 habits</span>
          </div>
          <Link
            href="/ramadan/tracker"
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline pt-0.5"
          >
            <span>Log or edit Day {activeItem.day}</span>
            <ArrowRight size={12} aria-hidden="true" />
          </Link>
        </div>
      )}
    </section>
  );
}

const WEEKDAY_HEADERS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;

/**
 * Interactive monthly calendar rail for the Hifz & Muraja'ah Planner.
 */
export function MonthlyHifzCalendarCard({
  selectedDate,
  onSelectDate,
  activeDateSet,
  studyDays,
}: {
  selectedDate: string; // YYYY-MM-DD
  onSelectDate: (dateStr: string) => void;
  activeDateSet: Set<string>;
  studyDays: number[];
}) {
  const [viewCursor, setViewCursor] = useState<{ year: number; month: number }>(() => {
    const [y, m] = selectedDate.split("-").map(Number);
    return { year: y || 2026, month: (m || 1) - 1 };
  });

  const todayStr = useMemo(() => new Date().toISOString().split("T")[0], []);

  const monthLabel = useMemo(() => {
    const dt = new Date(Date.UTC(viewCursor.year, viewCursor.month, 1));
    return dt.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  }, [viewCursor]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(Date.UTC(viewCursor.year, viewCursor.month, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewCursor.year, viewCursor.month + 1, 0)).getUTCDate();

    const list: Array<{ day: number | null; dateStr?: string; isStudyDay?: boolean }> = [];
    for (let i = 0; i < firstDay; i++) list.push({ day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const mStr = String(viewCursor.month + 1).padStart(2, "0");
      const dStr = String(d).padStart(2, "0");
      const dateStr = `${viewCursor.year}-${mStr}-${dStr}`;
      const dow = new Date(Date.UTC(viewCursor.year, viewCursor.month, d)).getUTCDay();
      list.push({
        day: d,
        dateStr,
        isStudyDay: studyDays.includes(dow),
      });
    }
    return list;
  }, [viewCursor, studyDays]);

  const shiftMonth = (delta: number) => {
    setViewCursor((prev) => {
      const dt = new Date(Date.UTC(prev.year, prev.month + delta, 1));
      return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() };
    });
  };

  return (
    <section
      aria-label="Study calendar"
      className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs space-y-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Study Calendar
          </span>
          <h3 className="font-display text-sm sm:text-base font-bold text-foreground">
            {monthLabel}
          </h3>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="grid size-7 place-items-center rounded-lg border border-border bg-background hover:bg-muted text-foreground cursor-pointer"
          >
            <ChevronLeft size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className="grid size-7 place-items-center rounded-lg border border-border bg-background hover:bg-muted text-foreground cursor-pointer"
          >
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAY_HEADERS.map((w) => (
          <div key={w} className="text-[10px] font-semibold uppercase text-muted-foreground py-1">
            {w}
          </div>
        ))}

        {calendarCells.map((cell, idx) => {
          if (!cell.day || !cell.dateStr) {
            return <div key={`empty-${idx}`} className="h-8" />;
          }
          const isSelected = cell.dateStr === selectedDate;
          const isToday = cell.dateStr === todayStr;
          const hasActivity = activeDateSet.has(cell.dateStr);

          return (
            <button
              key={cell.dateStr}
              type="button"
              onClick={() => onSelectDate(cell.dateStr!)}
              aria-label={`${cell.dateStr}${hasActivity ? " (activity logged)" : ""}`}
              aria-pressed={isSelected}
              className={`relative h-8 rounded-lg font-mono text-xs tabular-nums flex items-center justify-center transition-colors cursor-pointer ${
                isSelected
                  ? "bg-primary text-primary-foreground font-bold shadow-xs"
                  : isToday
                    ? "border border-primary/60 bg-primary/10 text-primary font-bold"
                    : cell.isStudyDay
                      ? "text-foreground hover:bg-muted"
                      : "text-muted-foreground/60 hover:bg-muted/60"
              }`}
            >
              <span>{cell.day}</span>
              {hasActivity && (
                <span
                  className={`absolute bottom-1 size-1 rounded-full ${
                    isSelected ? "bg-primary-foreground" : "bg-primary"
                  }`}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[11px] text-muted-foreground border-t border-border/60 pt-2.5">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-primary" />
          Session logged
        </span>
        {selectedDate !== todayStr && (
          <button
            type="button"
            onClick={() => {
              onSelectDate(todayStr);
              const [y, m] = todayStr.split("-").map(Number);
              setViewCursor({ year: y, month: m - 1 });
            }}
            className="font-semibold text-primary hover:underline cursor-pointer"
          >
            Back to Today
          </button>
        )}
      </div>
    </section>
  );
}
