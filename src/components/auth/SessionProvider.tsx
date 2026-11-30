"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  appFetch,
  SessionContext,
  type AppUser,
  type SessionContextValue,
  type SignOutReason,
} from "@/lib/app/client";
import {
  AUTH_SYNC_CHANNEL,
  AUTH_SYNC_STORAGE_KEY,
  isMediaPlaybackActive,
  isStandalonePwa,
  LAST_ACTIVE_STORAGE_KEY,
  PWA_CACHED_USER_KEY,
  shouldAutoLogoutForInactivity,
} from "@/lib/app/session-policy";

const INACTIVITY_NOTICE =
  "You were signed out after 30 minutes of inactivity. Sign in again to continue.";
const ACTIVITY_WRITE_THROTTLE_MS = 15_000;
const INACTIVITY_CHECK_INTERVAL_MS = 15_000;

type MeResponse = {
  user: AppUser | null;
  sessionIssuedAt?: number | null;
  sessionExpiresAt?: number | null;
};

type SyncEvent = {
  type: "login" | "logout";
  reason?: SignOutReason;
  at: number;
};

function readLastActiveMs(): number | null {
  try {
    const raw = window.localStorage.getItem(LAST_ACTIVE_STORAGE_KEY);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

function writeLastActiveMs(ms: number) {
  try {
    window.localStorage.setItem(LAST_ACTIVE_STORAGE_KEY, String(ms));
  } catch {}
}

function clearLastActiveMs() {
  try {
    window.localStorage.removeItem(LAST_ACTIVE_STORAGE_KEY);
  } catch {}
}

function readCachedPwaUser(): AppUser | null {
  try {
    const raw = window.localStorage.getItem(PWA_CACHED_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppUser> | null;
    if (!parsed || typeof parsed.id !== "string" || typeof parsed.email !== "string") {
      return null;
    }
    return parsed as AppUser;
  } catch {
    return null;
  }
}

function writeCachedPwaUser(user: AppUser | null) {
  try {
    if (!user) {
      window.localStorage.removeItem(PWA_CACHED_USER_KEY);
    } else {
      window.localStorage.setItem(PWA_CACHED_USER_KEY, JSON.stringify(user));
    }
  } catch {}
}

function broadcastAuthEvent(event: Omit<SyncEvent, "at">) {
  const payload: SyncEvent = { ...event, at: Date.now() };
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel(AUTH_SYNC_CHANNEL);
      ch.postMessage(payload);
      ch.close();
    }
  } catch {}
  try {
    window.localStorage.setItem(
      AUTH_SYNC_STORAGE_KEY,
      JSON.stringify({ ...payload, nonce: Math.random().toString(36).slice(2) })
    );
  } catch {}
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<AppUser | null>(null);
  const [ready, setReady] = useState(false);
  const [isPwa, setIsPwa] = useState(false);
  const [inactivityNotice, setInactivityNotice] = useState<string | null>(null);

  const isPwaRef = useRef(false);
  const userRef = useRef<AppUser | null>(null);
  const signingOutRef = useRef(false);
  const lastWriteRef = useRef(0);

  userRef.current = user;

  const clearInactivityNotice = useCallback(() => {
    setInactivityNotice(null);
  }, []);

  const performSignOut = useCallback(
    async (opts?: { reason?: SignOutReason; skipRemote?: boolean }) => {
      if (signingOutRef.current) return;
      signingOutRef.current = true;
      try {
        clearLastActiveMs();
        writeCachedPwaUser(null);
        setUserState(null);
        setReady(true);
        setInactivityNotice(opts?.reason === "inactivity" ? INACTIVITY_NOTICE : null);

        if (!opts?.skipRemote) {
          await appFetch("/api/app/auth/logout", { method: "POST", body: {} });
          broadcastAuthEvent({ type: "logout", reason: opts?.reason ?? "user" });
        }
      } finally {
        signingOutRef.current = false;
      }
    },
    []
  );

  const signOut = useCallback(
    async (opts?: { reason?: SignOutReason }) => {
      await performSignOut({ reason: opts?.reason ?? "user" });
    },
    [performSignOut]
  );

  const refresh = useCallback(async () => {
    const pwa = isStandalonePwa();
    isPwaRef.current = pwa;
    setIsPwa(pwa);

    // Inside an installed PWA, allow instant offline startup if a signed-in snapshot exists
    // while still checking the live server whenever online.
    if (pwa && typeof navigator !== "undefined" && !navigator.onLine) {
      const cached = readCachedPwaUser();
      if (cached) {
        setUserState(cached);
        setReady(true);
        return;
      }
    }

    const endpoint = pwa ? "/api/app/auth/me?pwa=1" : "/api/app/auth/me";
    const r = await appFetch<MeResponse>(endpoint);

    if (!r.ok) {
      if (pwa && r.status === 0) {
        const cached = readCachedPwaUser();
        if (cached) {
          setUserState(cached);
          setReady(true);
          return;
        }
      }
      setReady(true);
      return;
    }

    const serverUser = r.data.user;
    if (!serverUser) {
      clearLastActiveMs();
      writeCachedPwaUser(null);
      setUserState(null);
      setReady(true);
      return;
    }

    const lastActiveMs = readLastActiveMs();
    if (
      shouldAutoLogoutForInactivity({
        isPwa: pwa,
        lastActiveMs,
        sessionIssuedAtMs: r.data.sessionIssuedAt ?? null,
        isMediaPlaying: isMediaPlaybackActive(),
      })
    ) {
      await performSignOut({ reason: "inactivity" });
      return;
    }

    setUserState(serverUser);
    setInactivityNotice(null);
    if (pwa) {
      writeCachedPwaUser(serverUser);
    } else if (
      lastActiveMs === null ||
      (typeof r.data.sessionIssuedAt === "number" && r.data.sessionIssuedAt > lastActiveMs)
    ) {
      writeLastActiveMs(Date.now());
    }
    setReady(true);
  }, [performSignOut]);

  const setUser = useCallback((u: AppUser | null) => {
    const pwa = isStandalonePwa();
    isPwaRef.current = pwa;
    setIsPwa(pwa);
    setUserState(u);
    setReady(true);
    if (u) {
      setInactivityNotice(null);
      if (pwa) {
        writeCachedPwaUser(u);
      } else {
        const now = Date.now();
        lastWriteRef.current = now;
        writeLastActiveMs(now);
      }
      broadcastAuthEvent({ type: "login" });
    } else {
      clearLastActiveMs();
      writeCachedPwaUser(null);
    }
  }, []);

  // Initial session hydration
  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Cross-tab auth synchronization (login & logout reflected immediately across tabs)
  useEffect(() => {
    const handleSync = (evt: SyncEvent | null) => {
      if (!evt) return;
      if (evt.type === "logout") {
        void performSignOut({ reason: evt.reason ?? "user", skipRemote: true });
      } else if (evt.type === "login") {
        setInactivityNotice(null);
        void refresh();
      }
    };

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel(AUTH_SYNC_CHANNEL);
        channel.onmessage = (e) => handleSync(e.data as SyncEvent);
      }
    } catch {}

    const onStorage = (e: StorageEvent) => {
      if (e.key !== AUTH_SYNC_STORAGE_KEY || !e.newValue) return;
      try {
        handleSync(JSON.parse(e.newValue) as SyncEvent);
      } catch {}
    };
    window.addEventListener("storage", onStorage);

    return () => {
      channel?.close();
      window.removeEventListener("storage", onStorage);
    };
  }, [performSignOut, refresh]);

  // Browser inactivity auto-logout after 30 minutes (disabled in installed PWA)
  useEffect(() => {
    if (!user || isPwa) return;

    const checkAndTouch = (touch: boolean) => {
      if (!userRef.current || isPwaRef.current) return;
      const now = Date.now();
      const lastActiveMs = readLastActiveMs();
      const mediaPlaying = isMediaPlaybackActive();

      // Check expiration BEFORE updating lastActive so returning after >=30 min idle
      // logs out instead of silently resetting the clock. Active Quran/Adhkar playback
      // keeps the session alive until playback stops.
      if (
        shouldAutoLogoutForInactivity({
          isPwa: false,
          lastActiveMs,
          isMediaPlaying: mediaPlaying,
          nowMs: now,
        })
      ) {
        void performSignOut({ reason: "inactivity" });
        return;
      }

      if ((touch || mediaPlaying) && now - lastWriteRef.current >= ACTIVITY_WRITE_THROTTLE_MS) {
        lastWriteRef.current = now;
        writeLastActiveMs(now);
      }
    };

    const onUserActivity = () => checkAndTouch(true);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        checkAndTouch(false);
      }
    };

    const events: Array<keyof WindowEventMap> = [
      "pointerdown",
      "keydown",
      "touchstart",
      "scroll",
      "mousemove",
    ];
    for (const ev of events) {
      window.addEventListener(ev, onUserActivity, { passive: true });
    }
    document.addEventListener("visibilitychange", onVisibilityChange);

    const interval = window.setInterval(() => checkAndTouch(false), INACTIVITY_CHECK_INTERVAL_MS);

    return () => {
      for (const ev of events) {
        window.removeEventListener(ev, onUserActivity);
      }
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.clearInterval(interval);
    };
  }, [user, isPwa, performSignOut]);

  const value = useMemo<SessionContextValue>(
    () => ({
      user,
      ready,
      isPwa,
      inactivityNotice,
      setUser,
      signOut,
      refresh,
      clearInactivityNotice,
    }),
    [user, ready, isPwa, inactivityNotice, setUser, signOut, refresh, clearInactivityNotice]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
