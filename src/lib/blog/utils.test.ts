import { describe, it, expect } from "vitest";
import {
  slugifyTitle,
  extractPlainTextFromLexical,
  estimateReadingTimeMinutes,
  getCategoryLabel,
  sanitizeRelatedHref,
} from "./utils";

describe("blog utils", () => {
  it("slugifies article titles cleanly", () => {
    expect(slugifyTitle("How to Memorize Surah Al-Mulk (Step-by-Step)")).toBe(
      "how-to-memorize-surah-al-mulk-step-by-step"
    );
    expect(slugifyTitle("   Café & Qur'ān Tips!   ")).toBe("cafe-qur-an-tips");
    expect(slugifyTitle("")).toBe("");
  });

  it("extracts plain text from nested Lexical editor state", () => {
    const lexical = {
      root: {
        type: "root",
        children: [
          {
            type: "heading",
            children: [{ type: "text", text: "Getting Started" }],
          },
          {
            type: "paragraph",
            children: [
              { type: "text", text: "Open the " },
              { type: "text", text: "Madani Mushaf" },
              { type: "text", text: " before bed." },
            ],
          },
        ],
      },
    };
    expect(extractPlainTextFromLexical(lexical)).toBe(
      "Getting Started Open the Madani Mushaf before bed."
    );
    expect(extractPlainTextFromLexical(null)).toBe("");
  });

  it("estimates reading time cleanly and clamps to 1..60", () => {
    expect(estimateReadingTimeMinutes("")).toBe(1);
    const words450 = Array.from({ length: 450 }, () => "word").join(" ");
    expect(estimateReadingTimeMinutes(words450)).toBe(3);
  });

  it("resolves known categories and safe fallback", () => {
    expect(getCategoryLabel("hifz")).toBe("Hifz & Memorization");
    expect(getCategoryLabel("unknown")).toBe("Article");
  });

  it("sanitizes related links to prevent open redirects and XSS schemes", () => {
    expect(sanitizeRelatedHref("/quran/67")).toBe("/quran/67");
    expect(sanitizeRelatedHref("/#/editor?surah=18")).toBe("/#/editor?surah=18");
    expect(sanitizeRelatedHref("https://aayahstudio.vercel.app/today")).toBe(
      "https://aayahstudio.vercel.app/today"
    );
    expect(sanitizeRelatedHref("javascript:alert(1)")).toBeNull();
    expect(sanitizeRelatedHref("//evil.example.com")).toBeNull();
    expect(sanitizeRelatedHref("http://insecure.example.com")).toBeNull();
    expect(sanitizeRelatedHref("   ")).toBeNull();
  });
});
