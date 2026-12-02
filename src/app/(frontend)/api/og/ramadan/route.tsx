import { ImageResponse } from "next/og";
import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { getDhikrById } from "@/lib/adhkar/data";
import { rateLimit } from "@/lib/app/rate-limit";
import { BRAND_NAME, BRAND_TAGLINE, SOCIAL_LINKS } from "@/lib/brand";
import { getRamadanState } from "@/lib/ramadan/dates";
import {
  getRamadanOgDimensions,
  parseRamadanOgParams,
  type RamadanOgTheme,
} from "@/lib/ramadan/og-params";

export const runtime = "nodejs";
export const revalidate = 86400;

let cachedFigtreeRegular: ArrayBuffer | null | undefined;
let cachedFigtreeBold: ArrayBuffer | null | undefined;
let cachedFigtreeExtraBold: ArrayBuffer | null | undefined;
const cachedBadges: Partial<Record<"dark" | "light", string>> = {};

function loadFontFile(filename: string): ArrayBuffer | null {
  const fontPath = path.join(process.cwd(), "public", "fonts", filename);
  try {
    if (fs.existsSync(/*turbopackIgnore: true*/ fontPath)) {
      const buf = fs.readFileSync(/*turbopackIgnore: true*/ fontPath);
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    }
  } catch {}
  return null;
}

function loadFigtreeFonts() {
  if (cachedFigtreeRegular === undefined) {
    cachedFigtreeRegular = loadFontFile("Figtree-Regular.ttf");
  }
  if (cachedFigtreeBold === undefined) {
    cachedFigtreeBold = loadFontFile("Figtree-Bold.ttf");
  }
  if (cachedFigtreeExtraBold === undefined) {
    cachedFigtreeExtraBold = loadFontFile("Figtree-ExtraBold.ttf");
  }
  return {
    regular: cachedFigtreeRegular,
    bold: cachedFigtreeBold,
    extraBold: cachedFigtreeExtraBold,
  };
}

function loadBadge(variant: "dark" | "light"): string {
  if (cachedBadges[variant]) return cachedBadges[variant]!;
  const candidates =
    variant === "light"
      ? [
          path.join(process.cwd(), "public", "brand", "ayah-badge-light-96.png"),
          path.join(process.cwd(), "public", "brand", "ayah-badge-light-48.png"),
        ]
      : [
          path.join(process.cwd(), "public", "brand", "ayah-badge-dark-96.png"),
          path.join(process.cwd(), "public", "brand", "ayah-badge-dark-48.png"),
        ];

  for (const p of candidates) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ p)) {
        const buf = fs.readFileSync(/*turbopackIgnore: true*/ p);
        const encoded = `data:image/png;base64,${buf.toString("base64")}`;
        cachedBadges[variant] = encoded;
        return encoded;
      }
    } catch {}
  }
  return "";
}

function getClientIp(request: NextRequest): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip") || "unknown";
}

function getThemePalette(theme: RamadanOgTheme) {
  switch (theme) {
    case "light":
      return {
        bg: "linear-gradient(155deg, #ffffff 0%, #eef3f7 55%, #e4ebf2 100%)",
        fg: "#14183a",
        muted: "#5b6478",
        accent: "#178f4a",
        pillBg: "rgba(23, 143, 74, 0.10)",
        pillBorder: "rgba(23, 143, 74, 0.28)",
        quoteBg: "rgba(23, 143, 74, 0.06)",
        frameBorder: "rgba(26, 37, 71, 0.14)",
        cardBg: "rgba(255, 255, 255, 0.86)",
        badgeVariant: "light" as const,
      };
    case "green":
      return {
        bg: "linear-gradient(155deg, #178f4a 0%, #106a36 55%, #0a4221 100%)",
        fg: "#ffffff",
        muted: "#d1fae5",
        accent: "#a7f3d0",
        pillBg: "rgba(255, 255, 255, 0.14)",
        pillBorder: "rgba(255, 255, 255, 0.30)",
        quoteBg: "rgba(255, 255, 255, 0.09)",
        frameBorder: "rgba(255, 255, 255, 0.24)",
        cardBg: "rgba(10, 48, 25, 0.38)",
        badgeVariant: "dark" as const,
      };
    case "dark":
    default:
      return {
        bg: "linear-gradient(155deg, #141e3d 0%, #0c1329 55%, #070d1d 100%)",
        fg: "#eef2fb",
        muted: "#9aa6c4",
        accent: "#4cd68a",
        pillBg: "rgba(76, 214, 138, 0.14)",
        pillBorder: "rgba(76, 214, 138, 0.32)",
        quoteBg: "rgba(76, 214, 138, 0.08)",
        frameBorder: "rgba(76, 214, 138, 0.24)",
        cardBg: "rgba(20, 30, 61, 0.72)",
        badgeVariant: "dark" as const,
      };
  }
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = await rateLimit(`og-ramadan:${ip}`, 60, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Too many image requests. Please wait a moment and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfter) },
      },
    );
  }

  const { searchParams } = new URL(request.url);
  const params = parseRamadanOgParams(searchParams);
  const dims = getRamadanOgDimensions(params.size);
  const isStory = params.size === "story";
  const palette = getThemePalette(params.theme);
  const badgeDataUrl = loadBadge(palette.badgeVariant);
  const { regular: figtreeRegular, bold: figtreeBold, extraBold: figtreeExtraBold } = loadFigtreeFonts();
  const hasFigtree = Boolean(figtreeRegular || figtreeBold || figtreeExtraBold);

  const rState = getRamadanState(new Date(), 0);
  let kicker = "RAMADAN KAREEM";
  let transliterationLine = "Ramadan Mubarak";
  let headline = "Ramadan Mubarak";
  let subline = "May Allah accept your fasting, prayers, and sincere du'as.";
  let sourceLine = "";
  let countdownNumber: number | null = null;

  if (params.template === "countdown") {
    countdownNumber = params.days;
    kicker = params.name
      ? `RAMADAN ${rState.hijriYear} AH · FROM ${params.name.toUpperCase()}`
      : `COUNTDOWN TO RAMADAN ${rState.hijriYear} AH`;
    transliterationLine = "Allahumma ballighna Ramadan";
    headline =
      params.days === 0
        ? "Ramadan Mubarak"
        : params.days === 1
          ? "Ramadan Begins Tomorrow"
          : "Days to Ramadan";
    const expectedLabel = rState.expectedStartDate.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    subline = `Expected around ${expectedLabel} · Exact start depends on moon sighting.`;
    sourceLine = "O Allah, let us reach Ramadan";
  } else if (params.template === "greeting") {
    kicker = params.name ? `WARM WISHES FROM ${params.name.toUpperCase()}` : "RAMADAN MUBARAK";
    transliterationLine = "Ramadan Mubarak 'Alaykum";
    headline = params.name ? `Ramadan Mubarak from ${params.name}` : "Ramadan Mubarak";
    subline =
      "A blessed month of Qur'an, remembrance, and quiet mercy. Track your reading and prayers calmly with Aayah Studio.";
  } else if (params.template === "ayah") {
    kicker = "QUR'AN · SURAH AL-BAQARAH 2:183";
    transliterationLine =
      "Ya ayyuhalladhina amanu kutiba 'alaykumus-siyamu kama kutiba 'alalladhina min qablikum la'allakum tattaqun.";
    headline = "Decreed Upon You Is Fasting";
    subline =
      '"O you who have believed, decreed upon you is fasting as it was decreed upon those before you that you may become righteous."';
    sourceLine = "Surah Al-Baqarah · 2:183";
  } else if (params.template === "day") {
    kicker = "DAILY RAMADAN REFLECTION";
    transliterationLine = "Shahru Ramadanal-ladhi unzila fihil-Qur'an";
    headline = `Ramadan Day ${params.day} of 30`;
    subline = params.name
      ? `${params.name}'s daily Ramadan check-in — Suhoor, Iftar, Khatam, and Adhkar.`
      : "Stay steady with Suhoor & Iftar times, daily Khatam pages, and prophetic Adhkar.";
    sourceLine = `Day ${params.day} · Hijri Reminder`;
  } else if (params.template === "dua") {
    const dhikr = getDhikrById(params.id) ?? getDhikrById("ramadan-1");
    kicker = "AUTHENTIC RAMADAN DU'A";
    transliterationLine =
      dhikr?.transliteration ??
      "Dhahabaz-zama'u wabtallatil-'uruqu wa thabatal-ajru in sha' Allah";
    headline = dhikr?.title ?? "Upon Breaking the Fast";
    subline = dhikr ? `"${dhikr.translation_en}"` : "";
    sourceLine = dhikr ? `${dhikr.source.book} (${dhikr.source.hadith_reference})` : "";
  } else if (params.template === "laylat") {
    const laylat = getDhikrById("ramadan-2");
    kicker = "LAST 10 NIGHTS · LAYLAT AL-QADR";
    transliterationLine =
      laylat?.transliteration ?? "Allahumma innaka 'afuwwun tuhibbul-'afwa fa'fu 'anni";
    headline = "Seek Laylat al-Qadr in the Last 10 Nights";
    subline = laylat
      ? `"${laylat.translation_en}"`
      : '"O Allah, You are Pardoning and You love pardon, so pardon me."';
    sourceLine = laylat
      ? `${laylat.source.hadith_reference} (${laylat.source.grading})`
      : "Jami' at-Tirmidhi 3513 (Sahih)";
  }

  const translitSize =
    transliterationLine.length > 90
      ? isStory
        ? 30
        : 25
      : transliterationLine.length > 55
        ? isStory
          ? 34
          : 28
        : isStory
          ? 40
          : 34;

  const response = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: isStory ? "84px 72px" : "60px 64px",
          background: palette.bg,
          color: palette.fg,
          position: "relative",
          fontFamily: hasFigtree
            ? "Figtree"
            : "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        }}
      >
        {/* Outer Subtle Border Frame */}
        <div
          style={{
            position: "absolute",
            top: 26,
            left: 26,
            right: 26,
            bottom: 26,
            borderRadius: 28,
            border: `1.5px solid ${palette.frameBorder}`,
            display: "flex",
          }}
        />

        {/* Top Header: Brand Lockup & Kicker */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            {badgeDataUrl ? (
              <img
                src={badgeDataUrl}
                alt={BRAND_NAME}
                width={56}
                height={56}
                style={{ objectFit: "contain" }}
              />
            ) : (
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 14,
                  background: palette.accent,
                  color: "#ffffff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 24,
                  fontWeight: 800,
                }}
              >
                A
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: "-0.02em" }}>
                {BRAND_NAME}
              </span>
              <span style={{ fontSize: 15, color: palette.muted }}>{BRAND_TAGLINE}</span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "8px 18px",
              borderRadius: 999,
              background: palette.pillBg,
              border: `1px solid ${palette.pillBorder}`,
              color: palette.accent,
              fontSize: 14,
              fontWeight: 700,
              letterSpacing: "0.1em",
            }}
          >
            RAMADAN
          </div>
        </div>

        {/* Center Editorial Card */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            padding: isStory ? "56px 44px" : "44px 40px",
            borderRadius: 28,
            background: palette.cardBg,
            border: `1px solid ${palette.frameBorder}`,
            gap: isStory ? 26 : 18,
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: 15,
              fontWeight: 700,
              letterSpacing: "0.16em",
              color: palette.accent,
            }}
          >
            {kicker}
          </div>

          {countdownNumber !== null ? (
            <div
              style={{
                display: "flex",
                fontSize: isStory ? 184 : 152,
                fontWeight: 800,
                lineHeight: 0.95,
                letterSpacing: "-0.04em",
                color: palette.accent,
              }}
            >
              {String(countdownNumber)}
            </div>
          ) : null}

          <div
            style={{
              display: "flex",
              fontSize: isStory ? 46 : 38,
              fontWeight: 800,
              lineHeight: 1.15,
              letterSpacing: "-0.025em",
              maxWidth: "92%",
              justifyContent: "center",
            }}
          >
            {headline}
          </div>

          {/* Framed Transliteration Callout */}
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              textAlign: "center",
              padding: isStory ? "22px 30px" : "18px 26px",
              borderRadius: 20,
              background: palette.quoteBg,
              border: `1px solid ${palette.pillBorder}`,
              fontSize: translitSize,
              fontWeight: 700,
              lineHeight: 1.4,
              letterSpacing: "-0.015em",
              color: palette.fg,
              maxWidth: "92%",
            }}
          >
            {transliterationLine}
          </div>

          <div
            style={{
              display: "flex",
              fontSize: isStory ? 24 : 21,
              fontWeight: 400,
              lineHeight: 1.5,
              color: palette.muted,
              maxWidth: "88%",
              justifyContent: "center",
            }}
          >
            {subline}
          </div>

          {sourceLine ? (
            <div
              style={{
                display: "flex",
                padding: "8px 18px",
                borderRadius: 999,
                background: palette.pillBg,
                color: palette.accent,
                fontSize: 16,
                fontWeight: 700,
                marginTop: 4,
              }}
            >
              {sourceLine}
            </div>
          ) : null}
        </div>

        {/* Bottom Footer with Brand Handles from SOCIAL_LINKS */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            paddingTop: 12,
            borderTop: `1px solid ${palette.frameBorder}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 16, color: palette.muted }}>
            {SOCIAL_LINKS.map((s) => (
              <div key={s.platform} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ color: palette.accent, fontWeight: 700 }}>{s.label}:</span>
                <span>{s.handle}</span>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", fontSize: 16, fontWeight: 700, color: palette.accent }}>
            aayahstudio.com/ramadan
          </div>
        </div>
      </div>
    ),
    {
      width: dims.width,
      height: dims.height,
      fonts: [
        ...(figtreeRegular
          ? [{ name: "Figtree", data: figtreeRegular, style: "normal" as const, weight: 400 as const }]
          : []),
        ...(figtreeBold
          ? [{ name: "Figtree", data: figtreeBold, style: "normal" as const, weight: 700 as const }]
          : []),
        ...(figtreeExtraBold
          ? [{ name: "Figtree", data: figtreeExtraBold, style: "normal" as const, weight: 800 as const }]
          : []),
      ],
    },
  );

  response.headers.set(
    "Cache-Control",
    "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
  );
  return response;
}
