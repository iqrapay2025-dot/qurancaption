"use client";

import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SocialLinks } from "@/components/SocialLinks";

export function QuranShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col overflow-x-hidden">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <footer className="border-t border-border bg-card px-5 py-8 text-center text-sm text-muted-foreground">
        <div className="mx-auto max-w-6xl flex flex-col items-center gap-4">
          <div className="flex items-center gap-2">
            <picture className="size-7 block shrink-0">
              <source srcSet="/brand/ayah-badge-dark-48.webp" type="image/webp" />
              <img
                src="/brand/ayah-badge-dark-48.png"
                alt="Aayah Studio"
                width={28}
                height={28}
                loading="lazy"
                decoding="async"
                className="size-7 object-contain"
              />
            </picture>
            <span className="font-semibold text-foreground">Aayah Studio</span>
          </div>
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-1">
            <Link className="underline hover:text-foreground" href="/guide">
              Guide
            </Link>
            ·
            <Link className="underline hover:text-foreground" href="/quran">
              Quran
            </Link>
            ·
            <Link className="underline hover:text-foreground" href="/listen">
              Listen
            </Link>
            ·
            <Link className="underline hover:text-foreground" href="/editors">
              Editors
            </Link>
            ·
            <Link className="underline hover:text-foreground" href="/terms">
              Terms of use
            </Link>
            ·
            <Link className="underline hover:text-foreground" href="/privacy">
              Privacy policy
            </Link>
          </div>
          <SocialLinks className="justify-center" />
          <p className="text-xs">© Aayah Studio</p>
        </div>
      </footer>
    </div>
  );
}
