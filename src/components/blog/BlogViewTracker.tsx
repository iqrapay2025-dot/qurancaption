"use client";

import { useEffect } from "react";

const DAY_MS = 24 * 60 * 60 * 1000;

export function BlogViewTracker({ slug }: { slug: string }) {
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      const key = `qcs-blog-viewed-${slug}`;
      const previous = Number(window.localStorage.getItem(key) ?? 0);
      if (Number.isFinite(previous) && Date.now() - previous < DAY_MS) return;

      try {
        const response = await fetch("/api/blog/view", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug }),
        });
        if (!response.ok) return;
        const result = (await response.json()) as { counted?: boolean; viewCount?: number };
        if (result.counted) {
          window.localStorage.setItem(key, String(Date.now()));
          if (active && typeof result.viewCount === "number") {
            window.dispatchEvent(
              new CustomEvent("qcs:blog-view-count", {
                detail: { slug, viewCount: result.viewCount },
              }),
            );
          }
        }
      } catch (reason) {
        console.warn(
          "[blog/view] tracking failed:",
          reason instanceof Error ? reason.message : reason,
        );
      }
    }, 3000);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [slug]);

  return null;
}
