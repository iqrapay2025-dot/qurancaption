"use client";

import React, { useEffect, useState } from "react";
import { Bell, BellOff, Loader2, Send, Smartphone } from "lucide-react";
import {
  disablePushNotifications,
  enablePushNotifications,
  getPushNotificationStatus,
  sendTestPushNotification,
  type PushNotificationStatus,
} from "@/lib/app/push-client";
import { syncPushSchedule } from "@/lib/app/push-schedule-sync";

const INITIAL_STATUS: PushNotificationStatus = {
  supported: true,
  permission: "default",
  subscribed: false,
  endpoint: null,
  serverConfigured: true,
  iosNeedsHomeScreen: false,
};

export function PushNotificationsCard({
  compact = false,
  onStatusChange,
}: {
  compact?: boolean;
  onStatusChange?: (subscribed: boolean) => void;
}) {
  const [status, setStatus] = useState<PushNotificationStatus>(INITIAL_STATUS);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  const refreshStatus = async () => {
    const next = await getPushNotificationStatus();
    setStatus(next);
    onStatusChange?.(next.subscribed);
    setLoading(false);
  };

  useEffect(() => {
    void refreshStatus();
  }, []);

  const handleToggle = async () => {
    setToggling(true);
    setFeedback(null);

    if (status.subscribed) {
      const res = await disablePushNotifications();
      setFeedback({ type: res.ok ? "info" : "error", text: res.message });
    } else {
      const res = await enablePushNotifications();
      if (res.ok && res.endpoint) {
        void syncPushSchedule(res.endpoint, true);
      }
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
    }

    await refreshStatus();
    setToggling(false);
  };

  const handleTest = async () => {
    setTesting(true);
    setFeedback(null);
    const res = await sendTestPushNotification();
    setFeedback({ type: res.ok ? "success" : "error", text: res.message });
    setTesting(false);
    if (!res.ok) {
      await refreshStatus();
    }
  };

  return (
    <div
      className={
        compact
          ? "rounded-xl border border-border bg-background/60 p-3.5 space-y-3"
          : "rounded-sm border border-border bg-background/60 p-4 space-y-3"
      }
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
            {status.subscribed ? (
              <Bell size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <BellOff size={15} className="text-muted-foreground shrink-0" />
            )}
            <span>Push Notifications (This Device)</span>
            {!loading && status.subscribed && (
              <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                On
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
            Receive real Aayah Studio notifications for planner, adhkar, and Ramadan reminders, plus alerts when today&apos;s reminder emails are sent.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loading || toggling || status.iosNeedsHomeScreen || !status.supported}
            onClick={() => void handleToggle()}
            aria-pressed={status.subscribed}
            className={`inline-flex items-center gap-1.5 rounded-sm px-3.5 py-2 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
              status.subscribed
                ? "border border-border bg-card text-foreground hover:bg-muted"
                : "bg-emerald-600 text-white hover:bg-emerald-700"
            }`}
          >
            {toggling || loading ? (
              <Loader2 size={13} className="animate-spin" />
            ) : null}
            <span>
              {status.subscribed ? "Turn off" : "Enable notifications"}
            </span>
          </button>

          <button
            type="button"
            disabled={loading || testing || !status.subscribed || !status.serverConfigured}
            onClick={() => void handleTest()}
            className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted transition-colors disabled:opacity-50 cursor-pointer"
          >
            {testing ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Send size={13} />
            )}
            <span>Send test</span>
          </button>
        </div>
      </div>

      {status.iosNeedsHomeScreen && (
        <p className="flex items-start gap-2 rounded-sm border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-300">
          <Smartphone size={14} className="shrink-0 mt-0.5" />
          <span>
            On iPhone/iPad, tap <strong>Share → Add to Home Screen</strong> first, then open Aayah Studio from your Home Screen to enable push notifications.
          </span>
        </p>
      )}

      {!status.iosNeedsHomeScreen && !status.supported && !loading && (
        <p className="text-xs text-muted-foreground">
          Your browser does not support Web Push notifications.
        </p>
      )}

      {status.supported && !status.serverConfigured && !loading && (
        <p className="text-xs text-amber-700 dark:text-amber-300">
          Push notifications are waiting for server VAPID keys to be configured.
        </p>
      )}

      {status.permission === "denied" && !status.iosNeedsHomeScreen && !loading && (
        <p className="text-xs text-red-700 dark:text-red-300">
          Notifications are blocked in this browser&apos;s site settings. Allow notifications for Aayah Studio and try again.
        </p>
      )}

      {feedback && (
        <p
          role={feedback.type === "error" ? "alert" : "status"}
          className={`rounded-sm border p-2.5 text-xs ${
            feedback.type === "error"
              ? "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300"
              : feedback.type === "success"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-border bg-muted/50 text-foreground"
          }`}
        >
          {feedback.text}
        </p>
      )}
    </div>
  );
}
