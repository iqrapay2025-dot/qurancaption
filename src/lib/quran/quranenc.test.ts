import { describe, expect, it } from "vitest";
import { cleanQuranEncTranslation, getTranslations } from "./server";

describe("QuranEnc translations (Yoruba & Hausa)", () => {
  it("strips inline bracketed footnote numbers and normalizes spacing", () => {
    expect(
      cleanQuranEncTranslation("Ní orúkọ Allāhu, Àjọkẹ́-ayé, Àṣàkẹ́-ọ̀run.[1]  ")
    ).toBe("Ní orúkọ Allāhu, Àjọkẹ́-ayé, Àṣàkẹ́-ọ̀run.");
    expect(
      cleanQuranEncTranslation("Da sũnan Allah [2] , Mai rahama [3].")
    ).toBe("Da sũnan Allah, Mai rahama.");
  });

  it("exposes both yoruba_mikail and hausa_gummi in getTranslations()", async () => {
    const { translations } = await getTranslations();
    const ids = new Set(translations.map((t) => t.id));
    expect(ids.has("yoruba_mikail")).toBe(true);
    expect(ids.has("hausa_gummi")).toBe(true);
  });
});
