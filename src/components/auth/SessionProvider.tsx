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
  isStandalonePwa,
  LAST_ACTIVE_STORAGE_KEY,
  PWA_CACHED_USER_KEY,
} from "@/lib/app/session-policy";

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

function clearLegacyLastActiveMs() {
  try {
    window.localStorage.removeItem(LAST_ACTIVE_STORAGE_KEY);
  } catch {}
}

function readCachedUser(): AppUser | null {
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

function writeCachedUser(user: AppUser | null) {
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
  const signingOutRef = useRef(false);

  const clearInactivityNotice = useCallback(() => {}, []);

  const performSignOut = useCallback(
    async (opts?: { reason?: SignOutReason; skipRemote?: boolean }) => {
      if (signingOutRef.current) return;
      signingOutRef.current = true;
      try {
        clearLegacyLastActiveMs();
        writeCachedUser(null);
        setUserState(null);
        setReady(true);

        if (!opts?.skipRemote) {
          broadcastAuthEvent({ type: "logout", reason: opts?.reason ?? "user" });
          let pushEndpoint: string | null = null;
          try {
            if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
              const reg = await navigator.serviceWorker.getRegistration("/sw.js");
              const sub = await reg?.pushManager.getSubscription();
              if (sub) {
                pushEndpoint = sub.endpoint;
                await sub.unsubscribe().catch(() => {});
              }
            }
          } catch {}
          try {
            await appFetch("/api/app/auth/logout", {
              method: "POST",
              body: pushEndpoint ? { pushEndpoint } : {},
            });
          } catch {}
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
    setIsPwa(pwa);

    const cached = readCachedUser();

    // When offline, immediately restore the signed-in snapshot for both regular
    // browsers and installed PWAs so downloaded Quran & Adhkar stay unlocked.
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      if (cached) {
        setUserState(cached);
        setReady(true);
        return;
      }
    }

    const r = await appFetch<MeResponse>("/api/app/auth/me");

    if (!r.ok) {
      // Transient offline / 5xx network errors never log a signed-in user out.
      if ((r.status === 0 || r.status >= 500) && cached) {
        setUserState(cached);
      }
      setReady(true);
      return;
    }

    const serverUser = r.data.user;
    if (!serverUser) {
      clearLegacyLastActiveMs();
      writeCachedUser(null);
      setUserState(null);
      setReady(true);
      return;
    }

    setUserState(serverUser);
    writeCachedUser(serverUser);
    setReady(true);
  }, []);

  const setUser = useCallback((u: AppUser | null) => {
    const pwa = isStandalonePwa();
    setIsPwa(pwa);
    setUserState(u);
    setReady(true);
    if (u) {
      writeCachedUser(u);
      broadcastAuthEvent({ type: "login" });
    } else {
      clearLegacyLastActiveMs();
      writeCachedUser(null);
    }
  }, []);

  // Initial session hydration + silent sync when returning online
  useEffect(() => {
    void refresh();
    const onOnline = () => {
      void refresh();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [refresh]);

  // Cross-tab auth synchronization (login & logout reflected immediately across tabs)
  useEffect(() => {
    const handleSync = (evt: SyncEvent | null) => {
      if (!evt) return;
      if (evt.type === "logout") {
        void performSignOut({ reason: evt.reason ?? "user", skipRemote: true });
      } else if (evt.type === "login") {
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

  const value = useMemo<SessionContextValue>(
    () => ({
      user,
      ready,
      isPwa,
      inactivityNotice: null,
      setUser,
      signOut,
      refresh,
      clearInactivityNotice,
    }),
    [user, ready, isPwa, setUser, signOut, refresh, clearInactivityNotice]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
