import { describe, expect, it } from "vitest";
import {
  APPROVED_TAFSIR_EDITIONS,
  getDefaultTafsirSlug,
  getEnabledTafsirEditions,
  isEditionEnabled,
  resolveEditionByIdOrSlug,
} from "./editions";
import { APPROVED_SLUGS } from "../../../scripts/fetch-tafsir";

describe("APPROVED_TAFSIR_EDITIONS registry", () => {
  it("contains strictly the 8 approved English & Arabic editions", () => {
    expect(APPROVED_TAFSIR_EDITIONS).toHaveLength(8);
    expect(APPROVED_TAFSIR_EDITIONS.map((e) => e.slug)).toEqual([
      "en-tafisr-ibn-kathir",
      "tafsir-al-jalalayn",
      "ar-tafsir-ibn-kathir",
      "ar-tafsir-al-tabari",
      "ar-tafsir-al-baghawi",
      "ar-tafseer-al-qurtubi",
      "ar-tafsir-as-saadi",
      "ar-tafsir-muyassar",
    ]);
  });

  it("matches scripts/fetch-tafsir.ts approved slugs 1:1", () => {
    expect(APPROVED_SLUGS).toEqual(APPROVED_TAFSIR_EDITIONS.map((e) => e.slug));
  });

  it("excludes all disallowed or redundant tafsirs", () => {
    const excluded = [
      "maarif",
      "en-tafsir-maarif-ul-quran",
      "en-tazkirul-quran",
      "ur-tazkirul-quran",
      "ar-tafseer-tanwir-al-miqbas",
      "en-tafsir-ibn-abbas",
      "en-kashani-tafsir",
      "en-al-qushairi-tafsir",
      "en-tafsir-al-tustari",
      "ur-tafsir-fe-zalul-quran-syed-qatab",
      "al-i-rab-al-muyassar",
      "en-al-jalalayn",
      "ar-tafseer-al-saddi",
    ];
    for (const slug of excluded) {
      expect(resolveEditionByIdOrSlug(slug)).toBeNull();
    }
  });

  it("resolves English Ibn Kathir as abridged and Al-Jalalayn with creed caution note", () => {
    const ik = resolveEditionByIdOrSlug("en-tafisr-ibn-kathir");
    expect(ik?.name).toBe("Ibn Kathir (Abridged)");

    const jalalayn = resolveEditionByIdOrSlug("tafsir-al-jalalayn");
    expect(jalalayn?.cautionNote).toBe(
      "Concise and popular for beginners. For creed topics and prophetic stories, compare with other tafsirs.",
    );
  });

  it("keeps UNVERIFIED editions gated OFF by default and supports feature flag env controls", () => {
    expect(getEnabledTafsirEditions({})).toEqual([]);

    const single = getEnabledTafsirEditions({
      TAFSIR_ENABLED_EDITIONS: "ar-tafsir-al-tabari,invalid-slug",
    });
    expect(single.map((e) => e.slug)).toEqual(["ar-tafsir-al-tabari"]);

    const all = getEnabledTafsirEditions({ TAFSIR_ENABLE_UNVERIFIED: "true" });
    expect(all).toHaveLength(8);
    expect(isEditionEnabled(APPROVED_TAFSIR_EDITIONS[0], {})).toBe(false);
    expect(isEditionEnabled(APPROVED_TAFSIR_EDITIONS[0], { TAFSIR_ENABLE_UNVERIFIED: "1" })).toBe(true);
  });

  it("picks English Ibn Kathir for EN UI and Arabic Ibn Kathir for AR UI", () => {
    const slugs = APPROVED_TAFSIR_EDITIONS.map((e) => e.slug);
    expect(getDefaultTafsirSlug("en", slugs)).toBe("en-tafisr-ibn-kathir");
    expect(getDefaultTafsirSlug("ar", slugs)).toBe("ar-tafsir-ibn-kathir");
    expect(getDefaultTafsirSlug("ar-SA", slugs)).toBe("ar-tafsir-ibn-kathir");
    expect(getDefaultTafsirSlug("en", ["ibn_kathir", "muyassar"])).toBe("ibn_kathir");
  });
});
