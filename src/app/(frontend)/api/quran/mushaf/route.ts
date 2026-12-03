import { NextRequest, NextResponse } from "next/server";
import { fetchMushafPage } from "@/lib/mushaf/server";
import { clientIp } from "@/lib/app/http";
import { rateLimit } from "@/lib/app/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const rl = await rateLimit(`quran:mushaf:${clientIp(request)}`, 120, 60 * 1000, { failClosed: false });
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } },
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const pageParam = searchParams.get("page");
    const page = parseInt(pageParam || "1", 10);

    if (isNaN(page) || page < 1 || page > 604) {
      return NextResponse.json(
        { error: "Page must be an integer between 1 and 604" },
        { status: 400 }
      );
    }

    const data = await fetchMushafPage(page);

    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400",
      },
    });
  } catch (error: unknown) {
    console.error("API /api/quran/mushaf error:", error instanceof Error ? error.name : error);
    return NextResponse.json(
      { error: "Failed to load Mushaf page" },
      { status: 500 }
    );
  }
}
