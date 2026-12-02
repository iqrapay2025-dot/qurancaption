/**
 * Single-source registry of approved Tafsir editions for Aayah Studio.
 * Only the 8 vetted editions below are permitted; do not add unvetted works here.
 */

export const TAFSIR_API_VERSION = "v1.2.3" as const;
export const TAFSIR_STORAGE_KEY = "qcs-tafsir-edition" as const;
export const LEGACY_TAFSIR_STORAGE_KEY = "qcs-quran-tafsir" as const;

// DRAFT-FOR-SCHOLAR-REVIEW
export const TAFSIR_DISCLAIMER =
  "Tafsir is a human explanation of the Quran. Different scholars and traditions may differ; consult qualified scholars." as const;

export type TafsirLanguage = "english" | "arabic";
export type TafsirMethod = "transmitted reports" | "mixed" | "concise modern";
export type TafsirLicenseStatus = "VERIFIED" | "UNVERIFIED";

export interface TafsirEditionConfig {
  slug: string;
  legacyId?: "ibn_kathir" | "muyassar";
  name: string;
  nativeName: string;
  author: string;
  eraHijri: string;
  language: TafsirLanguage;
  dir: "ltr" | "rtl";
  langCode: "en" | "ar";
  method: TafsirMethod;
  note: string;
  cautionNote?: string;
  sourceUrl: string;
  sourceName: string;
  licenseStatus: TafsirLicenseStatus;
  version: string;
}

// DRAFT-FOR-SCHOLAR-REVIEW
export const APPROVED_TAFSIR_EDITIONS: readonly TafsirEditionConfig[] = [
  {
    slug: "en-tafisr-ibn-kathir",
    legacyId: "ibn_kathir",
    name: "Ibn Kathir (Abridged)",
    nativeName: "Tafsir Ibn Kathir (Abridged)",
    author: "Hafiz Ibn Kathir",
    eraHijri: "d. 774 AH",
    language: "english",
    dir: "ltr",
    langCode: "en",
    method: "transmitted reports",
    note: "Relies mainly on Quran, hadith and reports from the Companions and Successors; he usually comments on the strength of narrations.",
    sourceUrl: "https://qul.tarteel.ai/resources/tafsir/35",
    sourceName: "Quranic Universal Library (QUL)",
    licenseStatus: "UNVERIFIED",
    version: TAFSIR_API_VERSION,
  },
  {
    slug: "tafsir-al-jalalayn",
    name: "Al-Jalalayn",
    nativeName: "Tafsir al-Jalalayn",
    author: "Jalal al-Din al-Mahalli & Jalal al-Din al-Suyuti",
    eraHijri: "al-Mahalli d. 864 AH, al-Suyuti d. 911 AH",
    language: "english",
    dir: "ltr",
    langCode: "en",
    method: "mixed",
    note: "Very concise; the authors follow the Ash'ari school in creed, and it mentions some Israelite narrations without comment.",
    cautionNote:
      "Concise and popular for beginners. For creed topics and prophetic stories, compare with other tafsirs.",
    sourceUrl: "https://qul.tarteel.ai/resources/tafsir/573",
    sourceName: "Quranic Universal Library (QUL)",
    licenseStatus: "UNVERIFIED",
    version: TAFSIR_API_VERSION,
  },
  {
    slug: "ar-tafsir-ibn-kathir",
    name: "Tafsir Ibn Kathir",
    nativeName: "تفسير ابن كثير",
    author: "Hafiz Ibn Kathir",
    eraHijri: "d. 774 AH",
    language: "arabic",
    dir: "rtl",
    langCode: "ar",
    method: "transmitted reports",
    note: "Relies mainly on Quran, hadith and reports from the Companions and Successors; he usually comments on the strength of narrations.",
    sourceUrl: "https://qul.tarteel.ai/resources/tafsir/22",
    sourceName: "Quranic Universal Library (QUL)",
    licenseStatus: "UNVERIFIED",
    version: TAFSIR_API_VERSION,
  },
  {
    slug: "ar-tafsir-al-tabari",
    name: "Tafsir al-Tabari",
    nativeName: "تفسير الطبري",
    author: "Imam al-Tabari",
    eraHijri: "d. 310 AH",
    language: "arabic",
    dir: "rtl",
    langCode: "ar",
    method: "transmitted reports",
    note: "The earliest comprehensive tafsir, collecting reports with their chains; very detailed.",
    sourceUrl: "https://qul.tarteel.ai/resources/tafsir/37",
    sourceName: "Quranic Universal Library (QUL)",
    licenseStatus: "UNVERIFIED",
    version: TAFSIR_API_VERSION,
  },
  {
    slug: "ar-tafsir-al-baghawi",
    name: "Tafsir al-Baghawi",
    nativeName: "تفسير البغوي",
    author: "Imam al-Baghawi",
    eraHijri: "d. 516 AH",
    language: "arabic",
    dir: "rtl",
    langCode: "ar",
    method: "transmitted reports",
    note: "A concise tafsir based on transmitted reports.",
    sourceUrl: "https://qul.tarteel.ai/resources/tafsir/27",
    sourceName: "Quranic Universal Library (QUL)",
    licenseStatus: "UNVERIFIED",
    version: TAFSIR_API_VERSION,
  },
  {
    slug: "ar-tafseer-al-qurtubi",
    name: "Tafsir al-Qurtubi",
    nativeName: "تفسير القرطبي",
    author: "Imam al-Qurtubi",
    eraHijri: "d. 671 AH",
    language: "arabic",
    dir: "rtl",
    langCode: "ar",
    method: "mixed",
    note: "A Maliki jurist; especially strong on legal rulings derived from verses.",
    sourceUrl: "https://qul.tarteel.ai/resources/tafsir/23",
    sourceName: "Quranic Universal Library (QUL)",
    licenseStatus: "UNVERIFIED",
    version: TAFSIR_API_VERSION,
  },
  {
    slug: "ar-tafsir-as-saadi",
    name: "Tafsir As-Saadi",
    nativeName: "تفسير السعدي",
    author: "Shaykh Abd al-Rahman as-Saadi",
    eraHijri: "d. 1376 AH",
    language: "arabic",
    dir: "rtl",
    langCode: "ar",
    method: "concise modern",
    note: "A short, clear 20th-century tafsir.",
    sourceUrl: "https://qul.tarteel.ai/resources/tafsir/308",
    sourceName: "Quranic Universal Library (QUL)",
    licenseStatus: "UNVERIFIED",
    version: TAFSIR_API_VERSION,
  },
  {
    slug: "ar-tafsir-muyassar",
    legacyId: "muyassar",
    name: "Tafsir al-Muyassar",
    nativeName: "التفسير الميسر",
    author: "Committee of Scholars, King Fahd Glorious Quran Printing Complex",
    eraHijri: "1419 AH",
    language: "arabic",
    dir: "rtl",
    langCode: "ar",
    method: "concise modern",
    note: "A concise modern Arabic tafsir prepared by a committee of scholars at the King Fahd Glorious Quran Printing Complex.",
    sourceUrl: "https://qul.tarteel.ai/resources/tafsir/38",
    sourceName: "Quranic Universal Library (QUL)",
    licenseStatus: "UNVERIFIED",
    version: TAFSIR_API_VERSION,
  },
] as const;

export type ApprovedTafsirSlug = (typeof APPROVED_TAFSIR_EDITIONS)[number]["slug"];
export const LEGACY_TAFSIR_IDS = ["ibn_kathir", "muyassar"] as const;
export type LegacyTafsirId = (typeof LEGACY_TAFSIR_IDS)[number];

const SLUG_MAP = new Map<string, TafsirEditionConfig>(
  APPROVED_TAFSIR_EDITIONS.map((edition) => [edition.slug, edition]),
);
const LEGACY_MAP = new Map<string, TafsirEditionConfig>(
  APPROVED_TAFSIR_EDITIONS.filter((e) => e.legacyId).map((e) => [e.legacyId!, e]),
);

/** Resolve an approved slug or legacy ID ("ibn_kathir" / "muyassar") to its edition config. */
export function resolveEditionByIdOrSlug(idOrSlug: string | null | undefined): TafsirEditionConfig | null {
  if (!idOrSlug || typeof idOrSlug !== "string") return null;
  const normalized = idOrSlug.trim();
  return SLUG_MAP.get(normalized) ?? LEGACY_MAP.get(normalized) ?? null;
}

/** Determine whether a caller requested via a pre-existing legacy snapshot ID. */
export function isLegacyTafsirId(idOrSlug: string | null | undefined): idOrSlug is LegacyTafsirId {
  return idOrSlug === "ibn_kathir" || idOrSlug === "muyassar";
}

/** Check whether an approved edition is enabled under the current environment flags. */
export function isEditionEnabled(
  edition: TafsirEditionConfig,
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (edition.licenseStatus === "VERIFIED") return true;
  if (/^(1|true|yes)$/i.test((env.TAFSIR_ENABLE_UNVERIFIED ?? "").trim())) {
    return true;
  }
  const allowList = (env.TAFSIR_ENABLED_EDITIONS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return allowList.includes(edition.slug);
}

/** Return the approved editions active in the current environment. */
export function getEnabledTafsirEditions(
  env: Record<string, string | undefined> = process.env,
): TafsirEditionConfig[] {
  return APPROVED_TAFSIR_EDITIONS.filter((edition) => isEditionEnabled(edition, env));
}

/** Pick the default tafsir edition slug/ID for English or Arabic UI. */
export function getDefaultTafsirSlug(
  uiLang: string = "en",
  availableIds?: readonly string[],
): string {
  const isAr = uiLang.trim().toLowerCase().startsWith("ar");
  const preferredOrder = isAr
    ? ["ar-tafsir-ibn-kathir", "ar-tafsir-muyassar", "muyassar", "ibn_kathir"]
    : ["en-tafisr-ibn-kathir", "ibn_kathir", "ar-tafsir-ibn-kathir", "muyassar"];

  if (availableIds && availableIds.length > 0) {
    const availSet = new Set(availableIds);
    for (const candidate of preferredOrder) {
      if (availSet.has(candidate)) return candidate;
    }
    return availableIds[0];
  }
  return preferredOrder[0];
}
