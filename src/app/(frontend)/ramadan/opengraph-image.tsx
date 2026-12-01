import { ImageResponse } from "next/og";
import fs from "node:fs";
import path from "node:path";
import { BRAND_NAME, BRAND_TAGLINE } from "@/lib/brand";
import { getRamadanState } from "@/lib/ramadan/dates";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 3600;

function loadFontFile(filename: string): ArrayBuffer | null {
  try {
    const p = path.join(process.cwd(), "public", "fonts", filename);
    if (fs.existsSync(/*turbopackIgnore: true*/ p)) {
      const buf = fs.readFileSync(/*turbopackIgnore: true*/ p);
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    }
  } catch {}
  return null;
}

function loadAlmaraiFonts(): { regular: ArrayBuffer | null; bold: ArrayBuffer | null } {
  return {
    regular: loadFontFile("Almarai-Regular.ttf"),
    bold: loadFontFile("Almarai-Bold.ttf"),
  };
}

function loadDarkBadge(): string {
  try {
    const p = path.join(process.cwd(), "public", "brand", "ayah-badge-dark-96.png");
    if (fs.existsSync(/*turbopackIgnore: true*/ p)) {
      return `data:image/png;base64,${fs.readFileSync(/*turbopackIgnore: true*/ p).toString("base64")}`;
    }
  } catch {}
  return "";
}

export default async function RamadanOpenGraphImage() {
  const state = getRamadanState(new Date(), 0);
  const { regular: almaraiRegular, bold: almaraiBold } = loadAlmaraiFonts();
  const hasAlmarai = Boolean(almaraiRegular || almaraiBold);
  const badge = loadDarkBadge();

  const isUpcoming = state.phase === "before";
  const kicker = isUpcoming
    ? `COUNTDOWN TO RAMADAN ${state.hijriYear} AH`
    : state.phase === "during"
      ? `RAMADAN ${state.hijriYear} AH · DAY ${state.dayOfRamadan ?? 1} OF 30`
      : `RAMADAN HUB · ${BRAND_NAME.toUpperCase()}`;

  const bigMetric = isUpcoming ? String(state.daysUntilRamadan) : null;
  const headline = isUpcoming
    ? state.daysUntilRamadan === 1
      ? "Ramadan Begins Tomorrow"
      : "Days to Ramadan"
    : state.phase === "during"
      ? "Ramadan Mubarak"
      : "Ramadan Hub";
  const arabic = isUpcoming ? "اللَّهُمَّ بَلِّغْنَا رَمَضَانَ" : "رَمَضَانُ مُبَارَكٌ";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "48px 60px",
          background: "linear-gradient(145deg, #141e3d 0%, #0c1329 55%, #070d1d 100%)",
          color: "#eef2fb",
          fontFamily: hasAlmarai ? "Almarai" : "system-ui, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            {badge ? (
              <img src={badge} alt={BRAND_NAME} width={52} height={52} style={{ objectFit: "contain" }} />
            ) : null}
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: 26, fontWeight: 800 }}>{BRAND_NAME}</span>
              <span style={{ fontSize: 14, color: "#9aa6c4" }}>{BRAND_TAGLINE}</span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              padding: "6px 16px",
              borderRadius: 999,
              background: "rgba(76, 214, 138, 0.16)",
              border: "1px solid rgba(76, 214, 138, 0.36)",
              color: "#4cd68a",
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: "0.1em",
            }}
          >
            {kicker}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            gap: 12,
          }}
        >
          {bigMetric ? (
            <div
              style={{
                display: "flex",
                fontSize: 112,
                fontWeight: 900,
                lineHeight: 0.95,
                color: "#4cd68a",
              }}
            >
              {bigMetric}
            </div>
          ) : null}

          <div style={{ display: "flex", fontSize: 44, fontWeight: 800 }}>{headline}</div>

          <div
            style={{
              display: "flex",
              flexDirection: "row-reverse",
              flexWrap: "wrap",
              justifyContent: "center",
              alignItems: "center",
              width: "100%",
              columnGap: 14,
              rowGap: 8,
              fontFamily: hasAlmarai ? "Almarai" : "serif",
              fontSize: 56,
              fontWeight: 700,
              color: "#eef2fb",
            }}
          >
            {arabic
              .split(/\s+/)
              .filter(Boolean)
              .map((word, idx) => (
                <span key={`${idx}-${word}`}>{word}</span>
              ))}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "1px solid rgba(76, 214, 138, 0.22)",
            paddingTop: 14,
            fontSize: 16,
            color: "#9aa6c4",
          }}
        >
          <span>Suhoor · Iftar · Khatam · Adhkar · Tracker</span>
          <span style={{ color: "#4cd68a", fontWeight: 700 }}>aayahstudio.com/ramadan</span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        ...(almaraiRegular ? [{ name: "Almarai", data: almaraiRegular, style: "normal" as const, weight: 400 as const }] : []),
        ...(almaraiBold ? [{ name: "Almarai", data: almaraiBold, style: "normal" as const, weight: 700 as const }] : []),
      ],
    },
  );
}
