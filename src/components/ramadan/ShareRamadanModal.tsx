"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Check, Copy, Download, Share2, X } from "lucide-react";
import { getAdhkarByCategory } from "@/lib/adhkar/data";
import {
  buildRamadanOgUrl,
  buildRamadanShareText,
  parseRamadanOgParams,
  type RamadanOgSize,
  type RamadanOgTemplate,
  type RamadanOgTheme,
} from "@/lib/ramadan/og-params";

export interface ShareRamadanModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTemplate?: RamadanOgTemplate;
  initialDay?: number;
  initialDays?: number;
  initialDuaId?: string;
}

const TEMPLATE_OPTIONS: { value: RamadanOgTemplate; label: string }[] = [
  { value: "countdown", label: "Countdown" },
  { value: "greeting", label: "Greeting" },
  { value: "ayah", label: "Fasting Ayah" },
  { value: "day", label: "Ramadan Day" },
  { value: "dua", label: "Ramadan Du'a" },
  { value: "laylat", label: "Laylat al-Qadr" },
];

const THEME_OPTIONS: { value: RamadanOgTheme; label: string }[] = [
  { value: "dark", label: "Deep Navy" },
  { value: "green", label: "Emerald" },
  { value: "light", label: "Light" },
];

const SIZE_OPTIONS: { value: RamadanOgSize; label: string }[] = [
  { value: "square", label: "Square (1:1)" },
  { value: "story", label: "Story (9:16)" },
];

export function ShareRamadanModal({
  isOpen,
  onClose,
  initialTemplate = "greeting",
  initialDay = 1,
  initialDays,
  initialDuaId = "ramadan-1",
}: ShareRamadanModalProps) {
  const [template, setTemplate] = useState<RamadanOgTemplate>(initialTemplate);
  const [theme, setTheme] = useState<RamadanOgTheme>("dark");
  const [size, setSize] = useState<RamadanOgSize>("square");
  const [day, setDay] = useState<number>(initialDay);
  const [daysLeft, setDaysLeft] = useState<number | undefined>(initialDays);
  const [duaId, setDuaId] = useState<string>(initialDuaId);
  const [name, setName] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const ramadanDuas = useMemo(() => getAdhkarByCategory("ramadan"), []);

  useEffect(() => {
    if (!isOpen) return;
    setTemplate(initialTemplate);
    setDay(Math.max(1, Math.min(30, initialDay || 1)));
    setDaysLeft(initialDays);
    setDuaId(initialDuaId || "ramadan-1");
  }, [isOpen, initialTemplate, initialDay, initialDays, initialDuaId]);

  if (!isOpen) return null;

  const normalized = parseRamadanOgParams({
    template,
    theme,
    size,
    day: String(day),
    days: daysLeft !== undefined ? String(daysLeft) : undefined,
    id: duaId,
    name,
  });

  const ogPath = buildRamadanOgUrl({
    ...normalized,
    days: daysLeft,
  });
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://aayahstudio.com";
  const sharePageUrl = `${origin}/ramadan`;
  const shareText = buildRamadanShareText(normalized, sharePageUrl);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${shareText}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {}
  };

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const res = await fetch(ogPath);
      if (!res.ok) throw new Error("Failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `aayah-ramadan-${normalized.template}-${normalized.size}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      window.open(ogPath, "_blank", "noopener,noreferrer");
    } finally {
      setDownloading(false);
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator === "undefined" || !navigator.share) {
      await handleCopy();
      return;
    }

    try {
      if (typeof navigator.canShare === "function") {
        const res = await fetch(ogPath);
        if (res.ok) {
          const blob = await res.blob();
          const file = new File([blob], `aayah-ramadan-${normalized.template}.png`, {
            type: "image/png",
          });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: "Aayah Studio · Ramadan",
              text: shareText,
              files: [file],
            });
            return;
          }
        }
      }

      await navigator.share({
        title: "Aayah Studio · Ramadan",
        text: shareText,
        url: sharePageUrl,
      });
    } catch {}
  };

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const xHref = `https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}`;
  const telegramHref = `https://t.me/share/url?url=${encodeURIComponent(sharePageUrl)}&text=${encodeURIComponent(shareText)}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-ramadan-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs overflow-y-auto"
    >
      <div className="relative w-full max-w-2xl rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-2xl my-auto space-y-5">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close share dialog"
          className="absolute top-4 right-4 grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
        >
          <X size={18} aria-hidden="true" />
        </button>

        <div>
          <h3 id="share-ramadan-title" className="font-display text-lg font-bold text-foreground">
            Share Ramadan Card
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Customize a square post or 9:16 story card with Arabic script and Aayah Studio branding.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-[0.95fr_1.05fr] items-start">
          {/* Live Card Preview */}
          <div className="rounded-xl border border-border bg-muted/30 p-3 flex items-center justify-center">
            <img
              src={ogPath}
              alt={`Ramadan ${normalized.template} share card preview`}
              className={`rounded-lg border border-border/60 object-contain shadow-sm ${
                size === "story" ? "max-h-[300px] aspect-[9/16]" : "w-full max-w-[260px] aspect-square"
              }`}
            />
          </div>

          {/* Controls */}
          <div className="space-y-4">
            {/* Template */}
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1.5">
                Template
              </label>
              <div className="flex flex-wrap gap-1.5">
                {TEMPLATE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTemplate(opt.value)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      template === opt.value
                        ? "bg-primary text-primary-foreground"
                        : "border border-border bg-background text-foreground hover:bg-muted"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Day picker when template === "day" */}
            {template === "day" && (
              <div>
                <label htmlFor="share-ramadan-day" className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
                  Ramadan Day (1–30)
                </label>
                <input
                  id="share-ramadan-day"
                  type="number"
                  min={1}
                  max={30}
                  value={day}
                  onChange={(e) => setDay(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-mono text-foreground"
                />
              </div>
            )}

            {/* Days left picker when template === "countdown" */}
            {template === "countdown" && (
              <div>
                <label htmlFor="share-ramadan-days-left" className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
                  Days Until Ramadan (0–60)
                </label>
                <input
                  id="share-ramadan-days-left"
                  type="number"
                  min={0}
                  max={60}
                  value={normalized.days}
                  onChange={(e) => setDaysLeft(Math.max(0, Math.min(60, Number(e.target.value) || 0)))}
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-mono text-foreground"
                />
              </div>
            )}

            {/* Dua picker when template === "dua" */}
            {template === "dua" && (
              <div>
                <label htmlFor="share-ramadan-dua" className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
                  Select Du&apos;a
                </label>
                <select
                  id="share-ramadan-dua"
                  value={duaId}
                  onChange={(e) => setDuaId(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                >
                  {ramadanDuas.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Theme + Size */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1.5">
                  Theme
                </label>
                <div className="flex flex-wrap gap-1">
                  {THEME_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setTheme(opt.value)}
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        theme === opt.value
                          ? "bg-primary text-primary-foreground"
                          : "border border-border bg-background text-foreground hover:bg-muted"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1.5">
                  Size
                </label>
                <div className="flex flex-wrap gap-1">
                  {SIZE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSize(opt.value)}
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        size === opt.value
                          ? "bg-primary text-primary-foreground"
                          : "border border-border bg-background text-foreground hover:bg-muted"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Optional Personal Name */}
            <div>
              <label htmlFor="share-ramadan-name" className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
                Personal Name (optional, max 40 chars)
              </label>
              <input
                id="share-ramadan-name"
                type="text"
                maxLength={40}
                placeholder="e.g., Amina & Family"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground"
              />
            </div>

            {/* Primary Actions */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={handleDownload}
                disabled={downloading}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2.5 min-h-[42px] text-xs font-semibold text-primary-foreground hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                <Download size={14} aria-hidden="true" />
                <span>{downloading ? "Saving…" : "PNG"}</span>
              </button>

              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2.5 min-h-[42px] text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
              >
                {copied ? <Check size={14} className="text-primary" /> : <Copy size={14} />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>

              <button
                type="button"
                onClick={handleNativeShare}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2.5 min-h-[42px] text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
              >
                <Share2 size={14} aria-hidden="true" />
                <span>Share</span>
              </button>
            </div>

            {/* Social Fallbacks */}
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground pt-1">
              <span>Share via:</span>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-md border border-border px-2 py-1 text-foreground hover:bg-muted"
              >
                WhatsApp
              </a>
              <a
                href={xHref}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-md border border-border px-2 py-1 text-foreground hover:bg-muted"
              >
                X
              </a>
              <a
                href={telegramHref}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-md border border-border px-2 py-1 text-foreground hover:bg-muted"
              >
                Telegram
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
