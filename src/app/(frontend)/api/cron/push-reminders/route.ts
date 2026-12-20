import "server-only";

import crypto from "node:crypto";
import { getPayloadClient } from "@/lib/payload";
import {
  evaluateDuePushReminders,
  getLocalClockParts,
  normalizeHHMM,
  pruneLastSentMap,
  sanitizePushSchedule,
  type PushPrayerSchedule,
} from "@/lib/app/push-scheduler";
import {
  isPushConfigured,
  sendPushToSubscription,
  type StoredPushSubscription,
} from "@/lib/app/web-push";
import { applyMinuteAdjustment, cleanTimeStr } from "@/lib/prayer-times/client";
import type { PrayerName, PrayerTimings } from "@/lib/prayer-times/types";

export const maxDuration = 60;

async function fetchDailyPrayerTimings(
  prayer: PushPrayerSchedule,
  year: number,
  month: number,
  day: number,
  cache: Map<string, PrayerTimings | null>
): Promise<PrayerTimings | null> {
  if (prayer.useCustomTimes && prayer.customTimes) {
    return {
      Fajr: normalizeHHMM(prayer.customTimes.Fajr, "05:15"),
      Sunrise: normalizeHHMM(prayer.customTimes.Sunrise, "06:35"),
      Dhuhr: normalizeHHMM(prayer.customTimes.Dhuhr, "12:30"),
      Asr: normalizeHHMM(prayer.customTimes.Asr, "15:45"),
      Maghrib: normalizeHHMM(prayer.customTimes.Maghrib, "18:15"),
      Isha: normalizeHHMM(prayer.customTimes.Isha, "19:35"),
    };
  }

  const locKey =
    prayer.latitude !== undefined && prayer.longitude !== undefined
      ? `${prayer.latitude.toFixed(2)}_${prayer.longitude.toFixed(2)}`
      : `${prayer.city}_${prayer.country}`.toLowerCase().replace(/\s+/g, "_");
  const cacheKey = `${year}-${month}-${day}-${locKey}-m${prayer.methodId}-s${prayer.asrSchool}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey) ?? null;

  try {
    const url =
      prayer.latitude !== undefined && prayer.longitude !== undefined
        ? `https://api.aladhan.com/v1/timings/${String(day).padStart(2, "0")}-${String(month).padStart(2, "0")}-${year}?latitude=${prayer.latitude}&longitude=${prayer.longitude}&method=${prayer.methodId}&school=${prayer.asrSchool}&latitudeAdjustmentMethod=${prayer.highLatitudeMethod}`
        : `https://api.aladhan.com/v1/timingsByCity/${String(day).padStart(2, "0")}-${String(month).padStart(2, "0")}-${year}?city=${encodeURIComponent(prayer.city)}&country=${encodeURIComponent(prayer.country)}&method=${prayer.methodId}&school=${prayer.asrSchool}&latitudeAdjustmentMethod=${prayer.highLatitudeMethod}`;

    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) {
      cache.set(cacheKey, null);
      return null;
    }

    const json = (await res.json()) as {
      code?: number;
      data?: { timings?: Record<string, string> };
    };
    const raw = json?.code === 200 ? json.data?.timings : null;
    if (!raw) {
      cache.set(cacheKey, null);
      return null;
    }

    const names: PrayerName[] = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"];
    const adjusted: Partial<PrayerTimings> = {};
    for (const name of names) {
      const base = cleanTimeStr(raw[name] || "00:00");
      adjusted[name] = applyMinuteAdjustment(base, prayer.adjustments?.[name] ?? 0);
    }

    const timings = adjusted as PrayerTimings;
    cache.set(cacheKey, timings);
    return timings;
  } catch {
    cache.set(cacheKey, null);
    return null;
  }
}

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return new Response("Unauthorized", { status: 401 });
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return new Response("Unauthorized", { status: 401 });
  const token = auth.slice("Bearer ".length);
  const a = Buffer.from(token);
  const b = Buffer.from(secret);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return new Response("Unauthorized", { status: 401 });
  }

  if (!isPushConfigured()) {
    return Response.json({ ok: true, skipped: "vapid_not_configured" });
  }

  const now = new Date();
  const reqUrl = new URL(req.url);
  const testMode = reqUrl.searchParams.get("test");
  const emailsParam = reqUrl.searchParams.get("emails");
  const deadline = Date.now() + 50_000;
  const payload = await getPayloadClient();
  const prayerCache = new Map<string, PrayerTimings | null>();

  if (testMode === "morning-adhkar") {
    const emailFilter = emailsParam
      ? emailsParam
          .split(",")
          .map((e) => e.trim().toLowerCase())
          .filter(Boolean)
      : [];

    let userIds: Array<string | number> | null = null;
    if (emailFilter.length > 0) {
      const usersRes = await payload.find({
        collection: "users",
        where: { email: { in: emailFilter } },
        limit: 50,
        depth: 0,
        overrideAccess: true,
      });
      userIds = (usersRes.docs ?? []).map((u) => u.id);
      if (userIds.length === 0) {
        return Response.json({
          ok: true,
          mode: "morning-adhkar",
          matchedUsers: 0,
          sent: 0,
          failed: 0,
          deleted: 0,
        });
      }
    }

    const subsRes = await payload.find({
      collection: "push-subscriptions" as any,
      where: userIds
        ? {
            and: [
              { enabled: { not_equals: false } },
              { user: { in: userIds } },
            ],
          }
        : { enabled: { not_equals: false } },
      limit: 100,
      depth: 0,
      overrideAccess: true,
    });

    const subs = (subsRes.docs ?? []) as StoredPushSubscription[];
    let sent = 0;
    let failed = 0;
    let deleted = 0;
    for (const sub of subs) {
      if (Date.now() >= deadline) break;
      const outcome = await sendPushToSubscription(sub, {
        title: "Morning Adhkar Time",
        body: "Start your day with light, remembrance and protection.",
        url: "/adhkar/morning",
        tag: `adhkar-morning-test-${now.toISOString().slice(0, 10)}`,
      });
      if (outcome.ok) sent++;
      else {
        failed++;
        if (outcome.deleted) deleted++;
      }
    }

    return Response.json({
      ok: true,
      mode: "morning-adhkar",
      matchedDevices: subs.length,
      sent,
      failed,
      deleted,
    });
  }

  let checked = 0;
  let sent = 0;
  let failed = 0;
  let deleted = 0;
  let page = 1;
  let hasNext = true;

  while (hasNext && Date.now() < deadline) {
    const res = await payload.find({
      collection: "push-subscriptions" as any,
      where: {
        and: [
          { enabled: { not_equals: false } },
          { schedule: { exists: true } },
        ],
      },
      limit: 100,
      page,
      depth: 0,
      overrideAccess: true,
    });
    hasNext = Boolean(res.hasNextPage);
    page++;

    const docs = (res.docs ?? []) as Array<
      StoredPushSubscription & {
        schedule?: unknown;
        lastSentMap?: Record<string, string> | null;
      }
    >;

    for (const sub of docs) {
      if (Date.now() >= deadline) break;
      checked++;

      const schedule = sanitizePushSchedule(sub.schedule);
      if (!schedule) continue;

      let timings: PrayerTimings | null = null;
      if ((schedule.adhkar?.enabled || schedule.adhan?.enabled || schedule.ramadan) && schedule.prayer) {
        const local = getLocalClockParts(now, schedule.timezone);
        timings = await fetchDailyPrayerTimings(
          schedule.prayer,
          local.year,
          local.month,
          local.day,
          prayerCache
        );
      }

      const { dateKey, due } = evaluateDuePushReminders({
        now,
        schedule,
        timings,
        lastSentMap: sub.lastSentMap,
      });

      if (due.length === 0) continue;

      const updatedMap = pruneLastSentMap(sub.lastSentMap, dateKey);
      let rowDeleted = false;

      for (const item of due) {
        const outcome = await sendPushToSubscription(sub, {
          title: item.title,
          body: item.body,
          url: item.url,
          tag: item.tag,
        });
        if (outcome.ok) {
          sent++;
          updatedMap[item.key] = now.toISOString();
        } else {
          failed++;
          if (outcome.deleted) {
            deleted++;
            rowDeleted = true;
            break;
          }
        }
      }

      if (!rowDeleted) {
        try {
          await payload.update({
            collection: "push-subscriptions" as any,
            id: sub.id,
            data: { lastSentMap: updatedMap },
            overrideAccess: true,
            depth: 0,
          });
        } catch {}
      }
    }
  }

  return Response.json({
    ok: true,
    checked,
    sent,
    failed,
    deleted,
  });
}
