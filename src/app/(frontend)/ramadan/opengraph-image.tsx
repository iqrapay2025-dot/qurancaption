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

function loadFigtreeFonts() {
  return {
    regular: loadFontFile("Figtree-Regular.ttf"),
    bold: loadFontFile("Figtree-Bold.ttf"),
    extraBold: loadFontFile("Figtree-ExtraBold.ttf"),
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
  const { regular: figtreeRegular, bold: figtreeBold, extraBold: figtreeExtraBold } = loadFigtreeFonts();
  const hasFigtree = Boolean(figtreeRegular || figtreeBold || figtreeExtraBold);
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
  const transliteration = isUpcoming
    ? "Allahumma ballighna Ramadan — O Allah, let us reach Ramadan"
    : "Ramadan Mubarak 'Alaykum";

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
          fontFamily: hasFigtree
            ? "Figtree"
            : "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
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
            gap: 14,
          }}
        >
          {bigMetric ? (
            <div
              style={{
                display: "flex",
                fontSize: 118,
                fontWeight: 800,
                lineHeight: 0.95,
                letterSpacing: "-0.04em",
                color: "#4cd68a",
              }}
            >
              {bigMetric}
            </div>
          ) : null}

          <div style={{ display: "flex", fontSize: 44, fontWeight: 800, letterSpacing: "-0.02em" }}>
            {headline}
          </div>

          <div
            style={{
              display: "flex",
              padding: "12px 24px",
              borderRadius: 16,
              background: "rgba(76, 214, 138, 0.10)",
              border: "1px solid rgba(76, 214, 138, 0.28)",
              fontSize: 24,
              fontWeight: 700,
              color: "#eef2fb",
            }}
          >
            {transliteration}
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
        ...(figtreeRegular ? [{ name: "Figtree", data: figtreeRegular, style: "normal" as const, weight: 400 as const }] : []),
        ...(figtreeBold ? [{ name: "Figtree", data: figtreeBold, style: "normal" as const, weight: 700 as const }] : []),
        ...(figtreeExtraBold ? [{ name: "Figtree", data: figtreeExtraBold, style: "normal" as const, weight: 800 as const }] : []),
      ],
    },
  );
}
