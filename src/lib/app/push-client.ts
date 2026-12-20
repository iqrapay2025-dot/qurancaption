"use client";

export interface PushNotificationStatus {
  supported: boolean;
  permission: NotificationPermission | "unsupported";
  subscribed: boolean;
  endpoint: string | null;
  serverConfigured: boolean;
  iosNeedsHomeScreen: boolean;
}

export interface LocalNotificationPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

const DEFAULT_ICON = "/icon-192.png";
const DEFAULT_BADGE = "/notification-badge.png";

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window
  );
}

export function isIosSafariWithoutStandalone(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (!isIos) return false;
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return !isStandalone;
}

async function fetchPublicVapidKey(): Promise<{ enabled: boolean; publicKey: string | null }> {
  try {
    const res = await fetch("/api/push/config", { cache: "no-store" });
    if (!res.ok) return { enabled: false, publicKey: null };
    const data = (await res.json()) as { enabled?: boolean; publicKey?: string | null };
    return {
      enabled: Boolean(data.enabled && data.publicKey),
      publicKey: data.publicKey || null,
    };
  } catch {
    return { enabled: false, publicKey: null };
  }
}

export async function getCurrentPushEndpoint(): Promise<string | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    if (!reg) return null;
    const sub = await reg.pushManager.getSubscription();
    return sub?.endpoint ?? null;
  } catch {
    return null;
  }
}

export async function getPushNotificationStatus(): Promise<PushNotificationStatus> {
  const iosNeedsHomeScreen = isIosSafariWithoutStandalone();
  const supported = isPushSupported();
  if (!supported) {
    return {
      supported: false,
      permission: typeof Notification !== "undefined" ? Notification.permission : "unsupported",
      subscribed: false,
      endpoint: null,
      serverConfigured: false,
      iosNeedsHomeScreen,
    };
  }

  const [config, endpoint] = await Promise.all([
    fetchPublicVapidKey(),
    getCurrentPushEndpoint(),
  ]);

  return {
    supported: true,
    permission: Notification.permission,
    subscribed: Boolean(endpoint && Notification.permission === "granted"),
    endpoint,
    serverConfigured: config.enabled,
    iosNeedsHomeScreen,
  };
}

/**
 * Explicitly triggered by a user button tap (never on page load so iOS shows the prompt).
 */
export async function enablePushNotifications(): Promise<{
  ok: boolean;
  message: string;
  endpoint?: string;
}> {
  if (isIosSafariWithoutStandalone()) {
    return {
      ok: false,
      message: "On iPhone/iPad, tap Share → Add to Home Screen first to enable notifications.",
    };
  }
  if (!isPushSupported()) {
    return {
      ok: false,
      message: "This browser does not support push notifications.",
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return {
      ok: false,
      message:
        permission === "denied"
          ? "Notifications are blocked in your browser settings. Please allow them to continue."
          : "Notification permission was dismissed.",
    };
  }

  const config = await fetchPublicVapidKey();
  if (!config.enabled || !config.publicKey) {
    return {
      ok: false,
      message: "Push notifications are not configured on the server yet (missing VAPID keys).",
    };
  }

  try {
    const reg = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(config.publicKey),
      });
    }

    const res = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sub.toJSON()),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || data.ok === false) {
      return {
        ok: false,
        message: data.error || "Could not save this device's notification subscription.",
      };
    }

    return {
      ok: true,
      endpoint: sub.endpoint,
      message: "Notifications enabled for this device.",
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err || "");
    if (/push service error/i.test(rawMsg)) {
      return {
        ok: false,
        message:
          "Browser push service failed to register. Common fixes: (1) don't use Incognito/Private mode, (2) in Brave enable 'Use Google services for push messaging' under brave://settings/privacy, or (3) disable VPN/ad-blocker blocking push servers and try again.",
      };
    }
    return {
      ok: false,
      message: rawMsg || "Could not enable push notifications on this device.",
    };
  }
}

export async function disablePushNotifications(): Promise<{
  ok: boolean;
  message: string;
}> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return { ok: true, message: "Notifications turned off." };
  }

  try {
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    const sub = await reg?.pushManager.getSubscription();
    const endpoint = sub?.endpoint ?? null;

    if (endpoint) {
      await fetch("/api/push/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint }),
      }).catch(() => {});
    }

    if (sub) {
      await sub.unsubscribe().catch(() => {});
    }

    return { ok: true, message: "Notifications turned off for this device." };
  } catch {
    return { ok: false, message: "Could not disable notifications. Please try again." };
  }
}

export async function sendTestPushNotification(): Promise<{
  ok: boolean;
  message: string;
}> {
  const endpoint = await getCurrentPushEndpoint();
  try {
    const res = await fetch("/api/push/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(endpoint ? { endpoint } : {}),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      message?: string;
      error?: string;
    };
    if (!res.ok || data.ok === false) {
      return {
        ok: false,
        message: data.error || "Could not send test notification.",
      };
    }
    return {
      ok: true,
      message: data.message || "Test notification sent.",
    };
  } catch {
    return { ok: false, message: "Network error while sending test notification." };
  }
}

/**
 * Displays a real OS/browser notification branded with Aayah Studio via the Service Worker
 * (falling back to the Notification API when available).
 * Used to replace in-app reminder banners and toasts completely.
 */
export async function showRealNotification(
  payload: LocalNotificationPayload
): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission !== "granted") return false;

  const title = payload.title?.trim() || "Aayah Studio";
  const url =
    payload.url && payload.url.startsWith("/") && !payload.url.startsWith("//")
      ? payload.url
      : "/";
  const options: NotificationOptions = {
    body: payload.body || "",
    icon: new URL(DEFAULT_ICON, window.location.origin).href,
    badge: new URL(DEFAULT_BADGE, window.location.origin).href,
    tag: payload.tag,
    data: { url },
  };

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      if (reg && "showNotification" in reg) {
        await reg.showNotification(title, options);
        return true;
      }
    }
  } catch {}

  try {
    const n = new Notification(title, options);
    n.onclick = () => {
      window.focus();
      window.location.href = url;
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
