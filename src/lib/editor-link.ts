export const SURAH_VERSE_COUNTS: number[] = [
  7, 286, 200, 176, 120, 165, 206, 75, 129, 109,
  123, 111, 43, 52, 99, 128, 111, 110, 98, 135,
  112, 78, 118, 64, 77, 227, 93, 88, 69, 60,
  34, 30, 73, 54, 45, 83, 182, 88, 75, 85,
  54, 53, 89, 59, 37, 35, 38, 29, 18, 45,
  60, 49, 62, 55, 78, 96, 29, 22, 24, 13,
  14, 11, 11, 18, 12, 12, 30, 52, 52, 44,
  28, 28, 20, 56, 40, 31, 50, 40, 46, 42,
  29, 19, 36, 25, 22, 17, 19, 26, 30, 20,
  15, 21, 11, 8, 8, 19, 5, 8, 8, 11,
  11, 8, 3, 9, 5, 4, 7, 3, 6, 3,
  5, 4, 5, 6,
];

export interface EditorRange {
  surah: number;
  from: number;
  to: number;
}

export interface EditorLinkParams {
  surah: number;
  from?: number;
  to?: number;
  ayahs?: number[];
  reciter?: number;
  audioMode?: "chapter" | "ayah";
}

export interface ParsedEditorParams {
  valid: boolean;
  surah?: number;
  from?: number;
  to?: number;
  ranges?: EditorRange[];
  reciter?: number;
  audioMode?: "chapter" | "ayah";
}

/**
 * Returns the verse count for a surah (1 to 114).
 * Returns 0 if invalid surah.
 */
export function getSurahVerseCount(surah: number): number {
  if (!Number.isInteger(surah) || surah < 1 || surah > 114) return 0;
  return SURAH_VERSE_COUNTS[surah - 1] || 0;
}

/**
 * Normalizes a list of ayah numbers in a surah into sorted contiguous ranges.
 */
export function groupAyahsToRanges(surah: number, ayahs: number[]): EditorRange[] {
  const maxVerses = getSurahVerseCount(surah);
  if (!maxVerses || !Array.isArray(ayahs) || ayahs.length === 0) return [];
  const sorted = Array.from(
    new Set(ayahs.filter((n) => Number.isInteger(n) && n >= 1 && n <= maxVerses))
  ).sort((a, b) => a - b);
  if (sorted.length === 0) return [];

  const ranges: EditorRange[] = [];
  let start = sorted[0];
  let end = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === end + 1) {
      end = sorted[i];
    } else {
      ranges.push({ surah, from: start, to: end });
      start = sorted[i];
      end = sorted[i];
    }
  }
  ranges.push({ surah, from: start, to: end });
  return ranges;
}

/**
 * Builds a hash link for the caption editor with preselected surah and ayah range(s).
 * Example: buildEditorLink({ surah: 36, from: 5, to: 12 }) -> "/#/editor?surah=36&from=5&to=12"
 */
export function buildEditorLink(params?: EditorLinkParams): string {
  if (!params || !params.surah) {
    return "/#/editor";
  }

  const query = new URLSearchParams();
  query.set("surah", String(params.surah));

  if (params.ayahs && params.ayahs.length > 0) {
    const maxVerses = getSurahVerseCount(params.surah);
    const uniqueSorted = Array.from(
      new Set(params.ayahs.filter((n) => Number.isInteger(n) && n >= 1 && (!maxVerses || n <= maxVerses)))
    ).sort((a, b) => a - b);
    const ranges = groupAyahsToRanges(params.surah, uniqueSorted);
    if (ranges.length > 0) {
      query.set("from", String(ranges[0].from));
      query.set("to", String(ranges[0].to));
      if (ranges.length > 1) {
        query.set("ayahs", uniqueSorted.join(","));
      }
    }
  } else {
    if (params.from !== undefined && params.from !== null) {
      query.set("from", String(params.from));
    }
    if (params.to !== undefined && params.to !== null) {
      query.set("to", String(params.to));
    }
  }

  if (params.reciter !== undefined && Number.isInteger(params.reciter) && params.reciter > 0) {
    query.set("reciter", String(params.reciter));
  }
  if (params.audioMode === "ayah" || params.audioMode === "chapter") {
    query.set("audioMode", params.audioMode);
  }

  return `/#/editor?${query.toString()}`;
}

/**
 * Parses and validates editor hash or query string.
 * Enforces:
 * - surah: integer 1 to 114
 * - from, to: within that surah's verse count, and from <= to
 * - optional ayahs, reciter, audioMode
 * Invalid or missing values return { valid: false }.
 */
export function parseEditorHash(hashOrUrl: string): ParsedEditorParams {
  if (!hashOrUrl) return { valid: false };

  let queryStr = "";
  if (hashOrUrl.includes("?")) {
    queryStr = hashOrUrl.slice(hashOrUrl.indexOf("?") + 1);
  } else {
    return { valid: false };
  }

  const searchParams = new URLSearchParams(queryStr);
  const rawSurah = searchParams.get("surah");
  if (!rawSurah) return { valid: false };

  const surah = parseInt(rawSurah, 10);
  if (isNaN(surah) || surah < 1 || surah > 114 || !/^\d+$/.test(rawSurah.trim())) {
    return { valid: false };
  }

  const maxVerses = getSurahVerseCount(surah);
  const rawFrom = searchParams.get("from");
  const rawTo = searchParams.get("to");
  const rawAyahs = searchParams.get("ayahs");
  const rawReciter = searchParams.get("reciter");
  const rawAudioMode = searchParams.get("audioMode");

  let reciter: number | undefined;
  if (rawReciter !== null && rawReciter !== "") {
    if (!/^\d+$/.test(rawReciter.trim())) return { valid: false };
    const parsedReciter = parseInt(rawReciter, 10);
    if (!Number.isInteger(parsedReciter) || parsedReciter < 1) return { valid: false };
    reciter = parsedReciter;
  }

  let audioMode: "chapter" | "ayah" | undefined;
  if (rawAudioMode !== null && rawAudioMode !== "") {
    if (rawAudioMode !== "chapter" && rawAudioMode !== "ayah") return { valid: false };
    audioMode = rawAudioMode;
  }

  let ranges: EditorRange[] | undefined;
  if (rawAyahs !== null && rawAyahs !== "") {
    const parts = rawAyahs.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length === 0) return { valid: false };
    const nums: number[] = [];
    for (const part of parts) {
      if (!/^\d+$/.test(part)) return { valid: false };
      const n = parseInt(part, 10);
      if (n < 1 || n > maxVerses) return { valid: false };
      nums.push(n);
    }
    ranges = groupAyahsToRanges(surah, nums);
    if (ranges.length === 0) return { valid: false };
  }

  if (!rawFrom && !rawTo) {
    if (ranges && ranges.length > 0) {
      return {
        valid: true,
        surah,
        from: ranges[0].from,
        to: ranges[0].to,
        ranges,
        ...(reciter !== undefined ? { reciter } : {}),
        ...(audioMode ? { audioMode } : {}),
      };
    }
    return {
      valid: true,
      surah,
      from: 1,
      to: Math.min(maxVerses, 7),
      ...(reciter !== undefined ? { reciter } : {}),
      ...(audioMode ? { audioMode } : {}),
    };
  }

  if ((rawFrom && !/^\d+$/.test(rawFrom.trim())) || (rawTo && !/^\d+$/.test(rawTo.trim()))) {
    return { valid: false };
  }

  const from = rawFrom ? parseInt(rawFrom, 10) : 1;
  const to = rawTo ? parseInt(rawTo, 10) : maxVerses;

  if (isNaN(from) || isNaN(to) || from < 1 || to > maxVerses || from > to) {
    return { valid: false };
  }

  return {
    valid: true,
    surah,
    from,
    to,
    ...(ranges ? { ranges } : {}),
    ...(reciter !== undefined ? { reciter } : {}),
    ...(audioMode ? { audioMode } : {}),
  };
}
