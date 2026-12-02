import { ApiError, errorResponse, ummah } from "@/lib/quran/server";
import { rateLimit } from "@/lib/app/rate-limit";
import { clientIp } from "@/lib/app/http";
import { TAFSIR_API_VERSION } from "@/lib/tafsir/editions";
import {
  getFormattedTafsirEntry,
  TafsirStoreError,
  type LegacyTafsirLoader,
} from "@/lib/tafsir/store";

const LEGACY_UMMAH_LOADER: LegacyTafsirLoader = async (legacyId, surah) => {
  const d = await ummah<{
    surah: number;
    tafsir: { key: string; name: string; language: string; author?: string };
    verses: { ayah: number; text: string }[];
  }>(`/tafsir/${legacyId}/surah/${surah}`);
  const verses = Array.isArray(d?.verses) ? d.verses : [];
  return {
    ayahs: verses.map((v) => ({ surah, ayah: v.ayah, text: v.text })),
    emptyAyahs: [],
  };
};

export const GET = async (req: Request) => {
  // Rate limiting per IP: 60 requests per minute (src/lib/app/rate-limit.ts)
  const ip = clientIp(req);
  const rlResult = await rateLimit(`quran:tafsir:${ip}`, 60, 60 * 1000, { failClosed: false });
  if (!rlResult.ok) {
    return new Response(
      JSON.stringify({
        error: "Too many requests. Please try again later.",
        retryAfter: rlResult.retryAfter,
      }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": String(rlResult.retryAfter),
        },
      },
    );
  }

  const q = new URL(req.url).searchParams;
  const tafsir = q.get("tafsir");
  const surahStr = q.get("surah");
  const ayahStr = q.get("ayah");
  const versionParam = q.get("v");

  // Guard against any accidental bulk dataset requests
  if (q.has("all") || q.has("download") || q.has("bulk")) {
    return errorResponse(new ApiError("bad_request", "Bulk tafsir downloads are not supported.", 400));
  }

  const surah = Number(surahStr);
  const ayah = Number(ayahStr);

  try {
    if (!tafsir) {
      throw new ApiError("bad_request", "Missing required parameter 'tafsir'.", 400);
    }
    if (!surahStr || !Number.isInteger(surah) || surah < 1 || surah > 114) {
      throw new ApiError("bad_request", "Surah must be an integer between 1 and 114.", 400);
    }
    if (!ayahStr || !Number.isInteger(ayah) || ayah < 1) {
      throw new ApiError("bad_request", "Ayah must be a positive integer.", 400);
    }

    const entry = await getFormattedTafsirEntry(tafsir, surah, ayah, {
      legacyLoader: LEGACY_UMMAH_LOADER,
    });

    const isPinnedVersion = versionParam === TAFSIR_API_VERSION && entry.version === TAFSIR_API_VERSION;
    const headers: Record<string, string> = {
      "Cache-Control": isPinnedVersion
        ? "public, max-age=86400, s-maxage=31536000, immutable"
        : "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
    };

    return Response.json(entry, { headers });
  } catch (e: unknown) {
    if (e instanceof TafsirStoreError) {
      return errorResponse(new ApiError(e.code, e.message, e.status));
    }
    return errorResponse(e);
  }
};
