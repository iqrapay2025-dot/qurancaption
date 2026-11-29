import React from "react";
import { SOCIAL_LINKS, type SocialPlatform } from "@/lib/brand";

function SocialBrandIcon({ platform }: { platform: SocialPlatform }) {
  switch (platform) {
    case "instagram":
      return (
        <svg
          viewBox="0 0 24 24"
          className="size-4 shrink-0"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2Zm0 1.75a4 4 0 0 0-4 4v8.5a4 4 0 0 0 4 4h8.5a4 4 0 0 0 4-4v-8.5a4 4 0 0 0-4-4h-8.5Zm9.125 2.25a1.125 1.125 0 1 1 0 2.25 1.125 1.125 0 0 1 0-2.25ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 1.75a3.25 3.25 0 1 0 0 6.5 3.25 3.25 0 0 0 0-6.5Z" />
        </svg>
      );
    case "x":
      return (
        <svg
          viewBox="0 0 24 24"
          className="size-4 shrink-0"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231 5.45-6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77Z" />
        </svg>
      );
    case "tiktok":
      return (
        <svg
          viewBox="0 0 24 24"
          className="size-4 shrink-0"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M19.589 6.686a4.793 4.793 0 0 1-3.77-4.245V2h-3.445v13.672a2.896 2.896 0 0 1-5.201 1.743l-.002-.001.002.001a2.895 2.895 0 0 1 3.183-4.51v-3.5a6.329 6.329 0 0 0-5.394 10.692 6.33 6.33 0 0 0 10.857-4.424V8.687a8.182 8.182 0 0 0 4.773 1.526V6.79a4.831 4.831 0 0 1-1.003-.104Z" />
        </svg>
      );
  }
}

export function SocialLinks({
  variant = "default",
  showLabels = false,
  className = "",
}: {
  variant?: "default" | "dark";
  showLabels?: boolean;
  className?: string;
}) {
  const linkClass = showLabels
    ? variant === "dark"
      ? "inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-white/85 transition-colors hover:border-[#6fe3a0]/60 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-ring"
      : "inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
    : variant === "dark"
    ? "inline-flex size-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/80 transition-colors hover:border-[#6fe3a0]/60 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-ring"
    : "inline-flex size-9 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:border-primary/50 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring";

  return (
    <div
      className={`flex flex-wrap items-center gap-2 ${className}`.trim()}
      aria-label="Aayah Studio social links"
    >
      {SOCIAL_LINKS.map((item) => (
        <a
          key={item.platform}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Follow Aayah Studio on ${item.label}`}
          title={`${item.label} (${item.handle})`}
          className={linkClass}
        >
          <SocialBrandIcon platform={item.platform} />
          {showLabels ? (
            <span>
              <span className="font-semibold">{item.label}</span>{" "}
              <span className={variant === "dark" ? "text-white/60" : "text-muted-foreground"}>
                {item.handle}
              </span>
            </span>
          ) : (
            <span className="sr-only">{item.label}</span>
          )}
        </a>
      ))}
    </div>
  );
}
