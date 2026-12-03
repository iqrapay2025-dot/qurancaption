import { NextRequest, NextResponse } from "next/server";
import { createAyahOgImageResponse } from "@/lib/ayah-og";
import { clientIp } from "@/lib/app/http";
import { rateLimit } from "@/lib/app/rate-limit";

export const revalidate = 86400;

export async function GET(request: NextRequest) {
  const rl = await rateLimit(`og-ayah:${clientIp(request)}`, 60, 60_000, { failClosed: false });
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Too many image requests. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } },
    );
  }

  const { searchParams } = new URL(request.url);
  const surah = searchParams.get("surah") || searchParams.get("s") || "1";
  const ayah = searchParams.get("ayah") || searchParams.get("a") || "1";

  const response = await createAyahOgImageResponse(surah, ayah);
  response.headers.set(
    "Cache-Control",
    "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400"
  );
  return response;
}
