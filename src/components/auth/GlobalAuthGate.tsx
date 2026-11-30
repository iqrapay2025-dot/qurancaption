"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useSession } from "@/lib/app/client";
import { isOfflineAccessiblePath, isPublicPath } from "@/lib/app/session-policy";
import { AuthGateScreen } from "./AuthGateScreen";

export function GlobalAuthGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const session = useSession();
  const [hash, setHash] = useState("");
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    const syncHash = () => setHash(window.location.hash || "");
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  useEffect(() => {
    const syncOnline = () => setIsOffline(!navigator.onLine);
    syncOnline();
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);
    return () => {
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
    };
  }, []);

  // `/`, `/home`, `/editors`, and `/how-it-works` render <App />, which delegates
  // hash-view gating (`#/editor`, `#/projects`, `#/settings`) inside App.tsx
  // so the landing page and pricing view remain instantly interactive.
  const isLandingEntry =
    pathname === "/" ||
    pathname === "/home" ||
    pathname === "/editors" ||
    pathname === "/how-it-works";
  const requiresAuth = !isLandingEntry && !isPublicPath(pathname, hash);
  const allowOfflineAccess = isOffline && isOfflineAccessiblePath(pathname);

  if (!requiresAuth || allowOfflineAccess) {
    return <>{children}</>;
  }

  if (!session.ready) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-background text-foreground px-4">
        <Loader2 className="size-7 animate-spin text-primary" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">Checking your session…</p>
      </div>
    );
  }

  if (!session.user) {
    return <AuthGateScreen />;
  }

  return <>{children}</>;
}
