"use client";

import { useEffect } from "react";
import { loadPlan } from "@/lib/planner/storage";
import {
  checkDuePlannerReminders,
  dismissPlannerReminder,
} from "@/lib/planner/reminders";
import { showRealNotification } from "@/lib/app/push-client";
import { syncPushSchedule } from "@/lib/app/push-schedule-sync";

/**
 * Watches for due planner reminders (delivering them as real OS notifications)
 * and keeps this device's reminder schedule synced with the server for closed-app
 * background VAPID push notifications.
 */
export function PlannerReminderToast() {
  useEffect(() => {
    void syncPushSchedule();

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void syncPushSchedule();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    const plan = loadPlan();
    if (!plan) {
      return () => document.removeEventListener("visibilitychange", onVisibility);
    }

    const check = async () => {
      const due = checkDuePlannerReminders(plan);
      if (!due) return;
      const shown = await showRealNotification({
        title: due.title,
        body: due.body,
        url: "/planner",
        tag: `planner-${due.id}`,
      });
      if (shown) {
        dismissPlannerReminder(due.id);
      }
    };

    void check();
    const interval = setInterval(() => void check(), 30 * 1000);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return null;
}
