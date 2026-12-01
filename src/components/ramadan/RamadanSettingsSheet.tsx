"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Info, Mail, X } from "lucide-react";
import { appFetch, useSession, type AppUser } from "@/lib/app/client";
import {
  loadRamadanReminderSettings,
  saveRamadanReminderSettings,
  type RamadanReminderSettings,
  type SuhoorLeadMinutes,
} from "@/lib/ramadan/reminders";

export function RamadanSettingsSheet({
  isOpen,
  onClose,
  onSaved,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const session = useSession();
  const [settings, setSettings] = useState<RamadanReminderSettings>(() =>
    loadRamadanReminderSettings(),
  );
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSettings(loadRamadanReminderSettings());
      setEmailFeedback(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const update = (patch: Partial<RamadanReminderSettings>) => {
    const next = saveRamadanReminderSettings(patch);
    setSettings(next);
    onSaved?.();
  };

  const emailEnabled = Boolean(session.user?.ramadanDailyEnabled);

  const handleToggleDailyEmail = async () => {
    if (!session.user || emailBusy) return;
    setEmailBusy(true);
    setEmailFeedback(null);
    const nextVal = !emailEnabled;
    const res = await appFetch<{ user: AppUser }>("/api/app/account", {
      method: "PATCH",
      body: { ramadanDailyEnabled: nextVal },
    });
    setEmailBusy(false);
    if (!res.ok) {
      setEmailFeedback(res.error);
      return;
    }
    await session.refresh();
    setEmailFeedback(
      nextVal
        ? "Daily Ramadan email enabled. Only sends during Ramadan."
        : "Daily Ramadan email turned off.",
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ramadan-settings-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs overflow-y-auto"
    >
      <div className="relative w-full max-w-lg rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-2xl my-auto space-y-5">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Ramadan reminder settings"
          className="absolute top-4 right-4 grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
        >
          <X size={18} aria-hidden="true" />
        </button>

        <div className="flex items-start gap-2.5 pr-8">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <Bell size={17} aria-hidden="true" />
          </span>
          <div>
            <h3 id="ramadan-settings-title" className="font-display text-lg font-bold text-foreground">
              Ramadan Reminders &amp; Alerts
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Choose which gentle reminders appear during Suhoor, Iftar, prayer, and preparation.
            </p>
          </div>
        </div>

        {/* Honest browser scope notice */}
        <div className="rounded-xl border border-border bg-muted/40 px-3.5 py-2.5 flex items-start gap-2 text-xs text-muted-foreground">
          <Info size={14} className="text-primary shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            In-app reminders only fire reliably while Aayah Studio is open in your browser.
          </span>
        </div>

        {/* In-App Toggles */}
        <div className="space-y-3">
          <div className="rounded-xl border border-border p-3.5 space-y-2.5">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-foreground">Suhoor ending soon</div>
                <div className="text-[11px] text-muted-foreground">Alert before Fajr based on your prayer location</div>
              </div>
              <input
                type="checkbox"
                checked={settings.suhoorEnabled}
                onChange={(e) => update({ suhoorEnabled: e.target.checked })}
                className="size-4 accent-primary"
              />
            </label>

            {settings.suhoorEnabled && (
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60 text-xs">
                <span className="text-muted-foreground">Lead time:</span>
                <div className="flex items-center gap-1">
                  {([10, 20, 30, 45] as SuhoorLeadMinutes[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => update({ suhoorLeadMinutes: m })}
                      className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold cursor-pointer ${
                        settings.suhoorLeadMinutes === m
                          ? "bg-primary text-primary-foreground"
                          : "border border-border bg-background text-foreground hover:bg-muted"
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {([
            {
              key: "iftarEnabled" as const,
              title: "Iftar in 15 minutes",
              desc: "Gentle reminder shortly before Maghrib sunset",
            },
            {
              key: "taraweehEnabled" as const,
              title: "Time for Taraweeh",
              desc: "Optional reminder after Isha prayer begins",
            },
            {
              key: "khatamEnabled" as const,
              title: "Today's Quran reading is due",
              desc: "Remind if an active Khatam plan still has unread pages today",
            },
          ]).map((row) => (
            <label
              key={row.key}
              className="rounded-xl border border-border p-3.5 flex items-center justify-between gap-3 cursor-pointer"
            >
              <div>
                <div className="text-xs font-semibold text-foreground">{row.title}</div>
                <div className="text-[11px] text-muted-foreground">{row.desc}</div>
              </div>
              <input
                type="checkbox"
                checked={settings[row.key]}
                onChange={(e) => update({ [row.key]: e.target.checked })}
                className="size-4 accent-primary"
              />
            </label>
          ))}
        </div>

        {/* Optional Daily Ramadan Email */}
        <div className="rounded-xl border border-primary/25 bg-primary/5 p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              <Mail size={15} className="text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="text-xs font-semibold text-foreground">
                  Daily Ramadan Email (Optional)
                </div>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Receives &ldquo;Ramadan Day N&rdquo;, a featured Ramadan du&apos;a, and quick links to your Hub &amp; Khatam plan during Ramadan only.
                </p>
              </div>
            </div>

            {session.user ? (
              <button
                type="button"
                disabled={emailBusy}
                onClick={handleToggleDailyEmail}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  emailEnabled
                    ? "border border-border bg-card text-foreground hover:bg-muted"
                    : "bg-primary text-primary-foreground hover:opacity-95"
                }`}
              >
                {emailBusy ? "Saving…" : emailEnabled ? "Turn off" : "Opt in"}
              </button>
            ) : (
              <Link
                href="/#/settings"
                onClick={onClose}
                className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-95"
              >
                Sign in
              </Link>
            )}
          </div>

          {emailFeedback && (
            <p className="text-[11px] text-primary font-medium">{emailFeedback}</p>
          )}
        </div>
      </div>
    </div>
  );
}
