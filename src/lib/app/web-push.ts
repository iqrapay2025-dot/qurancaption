import "server-only";

import * as webpush from "web-push";
import { getPayloadClient } from "@/lib/payload";

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  badge?: string;
}

export interface StoredPushSubscription {
  id: string | number;
  endpoint: string;
  p256dh: string;
  auth: string;
  enabled?: boolean | null;
}

export interface PushSendResult {
  ok: boolean;
  deleted: boolean;
  statusCode?: number;
  error?: string;
}

export interface PushBatchResult {
  sent: number;
  failed: number;
  deleted: number;
  errors: string[];
}

const DEFAULT_ICON = "/icon-192.png";
const DEFAULT_BADGE = "/brand/ayah-badge-light-96.png";
const DEFAULT_SUBJECT = "mailto:support@aayahstudio.com";

/**
 * Normalizes a VAPID subject into a bare `mailto:user@domain` or `https://...` URI.
 * Strips display names and angle brackets (e.g. `My App <me@x.com>` -> `mailto:me@x.com`)
 * because Apple Push Service (iOS) and Firefox reject bracketed contacts.
 */
export function normalizeVapidSubject(raw?: string | null): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return DEFAULT_SUBJECT;

  if (/^https:\/\//i.test(trimmed)) return trimmed;

  const angleMatch = trimmed.match(/<([^>]+)>/);
  const candidate = (angleMatch ? angleMatch[1] : trimmed).trim();
  const bare = candidate.replace(/^mailto:/i, "").trim();

  if (/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(bare)) {
    return `mailto:${bare}`;
  }
  return DEFAULT_SUBJECT;
}

export function getPublicVapidKey(): string | null {
  const key = (
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
    process.env.VAPID_PUBLIC_KEY ||
    ""
  )
    .trim()
    .replace(/^["']|["']$/g, "");
  return key || null;
}

function getPrivateVapidKey(): string | null {
  const key = (process.env.VAPID_PRIVATE_KEY || "")
    .trim()
    .replace(/^["']|["']$/g, "");
  return key || null;
}

export function isPushConfigured(): boolean {
  return Boolean(getPublicVapidKey() && getPrivateVapidKey());
}

export function isValidPushEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== "string") return false;
  const trimmed = endpoint.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:") return true;
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

let vapidConfiguredFor: string | null = null;

function ensureVapidConfigured(): boolean {
  const publicKey = getPublicVapidKey();
  const privateKey = getPrivateVapidKey();
  if (!publicKey || !privateKey) return false;

  const subject = normalizeVapidSubject(process.env.VAPID_SUBJECT || process.env.EMAIL_FROM);
  const cacheKey = `${subject}|${publicKey}|${privateKey}`;
  if (vapidConfiguredFor !== cacheKey) {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    vapidConfiguredFor = cacheKey;
  }
  return true;
}

export function sanitizePushUrl(url?: string): string {
  if (!url || typeof url !== "string") return "/";
  const trimmed = url.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  return "/";
}

export async function deleteSubscriptionById(id: string | number): Promise<void> {
  try {
    const payload = await getPayloadClient();
    await payload.delete({
      collection: "push-subscriptions" as any,
      id,
      overrideAccess: true,
    });
  } catch (e) {
    console.warn("[web-push] failed to delete subscription", id, e instanceof Error ? e.message : e);
  }
}

export async function sendPushToSubscription(
  sub: StoredPushSubscription,
  message: PushPayload
): Promise<PushSendResult> {
  if (!ensureVapidConfigured()) {
    return {
      ok: false,
      deleted: false,
      error: "Web Push VAPID keys are not configured on the server.",
    };
  }

  const payloadJson = JSON.stringify({
    title: message.title || "Aayah Studio",
    body: message.body || "",
    url: sanitizePushUrl(message.url),
    tag: message.tag,
    icon: message.icon || DEFAULT_ICON,
    badge: message.badge || DEFAULT_BADGE,
  });

  try {
    await webpush.sendNotification(
      {
        endpoint: sub.endpoint,
        keys: {
          p256dh: sub.p256dh,
          auth: sub.auth,
        },
      },
      payloadJson,
      { TTL: 86_400 }
    );

    try {
      const payload = await getPayloadClient();
      await payload.update({
        collection: "push-subscriptions" as any,
        id: sub.id,
        data: { lastUsedAt: new Date().toISOString() },
        overrideAccess: true,
        depth: 0,
      });
    } catch {}

    return { ok: true, deleted: false };
  } catch (err: unknown) {
    const statusCode =
      typeof err === "object" && err !== null && "statusCode" in err
        ? Number((err as { statusCode?: unknown }).statusCode)
        : undefined;
    const errMsg = err instanceof Error ? err.message : String(err);

    // 404 / 410: subscription expired or device unregistered — delete it.
    if (statusCode === 404 || statusCode === 410) {
      await deleteSubscriptionById(sub.id);
      return {
        ok: false,
        deleted: true,
        statusCode,
        error: "Device subscription expired and was removed.",
      };
    }

    // 400 / 401 / 403: VAPID key mismatch or bad subject — keep row and log clearly.
    if (statusCode === 400 || statusCode === 401 || statusCode === 403) {
      console.error(
        `[web-push] auth/key error (HTTP ${statusCode}) for subscription ${sub.id}: ${errMsg}. ` +
          "Check NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT (bare mailto:address). Subscription was NOT deleted."
      );
      return {
        ok: false,
        deleted: false,
        statusCode,
        error: `Push server rejected the VAPID key or subject (HTTP ${statusCode}).`,
      };
    }

    console.error(`[web-push] send failed for subscription ${sub.id}:`, statusCode, errMsg);
    return {
      ok: false,
      deleted: false,
      statusCode,
      error: errMsg || "Failed to send push notification.",
    };
  }
}

export async function sendPushToUser(
  userId: string | number,
  message: PushPayload
): Promise<PushBatchResult> {
  if (!isPushConfigured()) {
    return { sent: 0, failed: 0, deleted: 0, errors: [] };
  }

  const payload = await getPayloadClient();
  const res = await payload.find({
    collection: "push-subscriptions" as any,
    where: {
      and: [
        { user: { equals: userId } },
        { enabled: { not_equals: false } },
      ],
    },
    limit: 25,
    depth: 0,
    overrideAccess: true,
  });

  const subs = (res.docs ?? []) as StoredPushSubscription[];
  if (subs.length === 0) {
    return { sent: 0, failed: 0, deleted: 0, errors: [] };
  }

  const outcomes = await Promise.all(
    subs.map((sub) => sendPushToSubscription(sub, message))
  );

  let sent = 0;
  let failed = 0;
  let deleted = 0;
  const errors: string[] = [];

  for (const outcome of outcomes) {
    if (outcome.ok) {
      sent++;
    } else {
      failed++;
      if (outcome.deleted) deleted++;
      if (outcome.error) errors.push(outcome.error);
    }
  }

  return { sent, failed, deleted, errors };
}

export async function deleteSubscriptionByEndpoint(endpoint: string): Promise<boolean> {
  if (!isValidPushEndpoint(endpoint)) return false;
  try {
    const payload = await getPayloadClient();
    const existing = await payload.find({
      collection: "push-subscriptions" as any,
      where: { endpoint: { equals: endpoint.trim() } },
      limit: 5,
      depth: 0,
      overrideAccess: true,
    });
    const docs = (existing.docs ?? []) as Array<{ id: string | number }>;
    for (const doc of docs) {
      await payload.delete({
        collection: "push-subscriptions" as any,
        id: doc.id,
        overrideAccess: true,
      });
    }
    return docs.length > 0;
  } catch (e) {
    console.warn("[web-push] failed to delete by endpoint:", e instanceof Error ? e.message : e);
    return false;
  }
}
