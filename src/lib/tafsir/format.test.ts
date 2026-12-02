import { describe, expect, it } from "vitest";
import {
  decodeEntities,
  formatTafsirText,
  normalizeEmptyAyahsPayload,
  normalizeRawSurahPayload,
  resolveSurahAyahEntry,
  sanitizeTafsirHtml,
} from "./format";

describe("sanitizeTafsirHtml", () => {
  it("keeps allowlisted semantic tags and safe span[dir,lang] attributes", () => {
    const input =
      '<p>Commentary with <strong>bold</strong>, <em>italics</em>, <sup>1</sup>, <span dir="rtl" lang="ar">بسم الله</span><br>next line.</p>';
    const out = sanitizeTafsirHtml(input);
    expect(out).toBe(
      '<p>Commentary with <strong>bold</strong>, <em>italics</em>, <sup>1</sup>, <span dir="rtl" lang="ar">بسم الله</span><br />next line.</p>',
    );
  });

  it("strips script, svg, iframe, event handlers, and javascript: URIs", () => {
    const malicious =
      '<p onclick="alert(1)">Safe text</p><script>alert("xss")</script><img src=x onerror="fetch(\'https://evil.example\')"><a href="javascript:alert(1)" style="color:red">Click</a><svg onload="alert(2)"><path /></svg><span dir="rtl" onmouseover="evil()" lang="ar">عربي</span>';
    const out = sanitizeTafsirHtml(malicious);
    expect(out).not.toContain("<script");
    expect(out).not.toContain("alert(");
    expect(out).not.toContain("onerror");
    expect(out).not.toContain("onclick");
    expect(out).not.toContain("onmouseover");
    expect(out).not.toContain("javascript:");
    expect(out).not.toContain("<svg");
    expect(out).toContain("<p>Safe text</p>");
    expect(out).toContain('<span dir="rtl" lang="ar">عربي</span>');
    expect(out).toContain("Click");
  });
});

describe("formatTafsirText", () => {
  it("cleans HTML tags, decodes entities, and protects against double-encoded XSS", () => {
    const raw =
      "<p>Introduction &amp; Context:</p><p>The Prophet (SAW) &quot;spoke&quot; &lt;script&gt;alert(1)&lt;/script&gt; and &mdash; note.<script>bad()</script></p>";
    const formatted = formatTafsirText(raw, "english");

    expect(formatted.plainText).not.toContain("<script>");
    expect(formatted.plainText).not.toContain("bad()");
    expect(formatted.blocks.some((b) => b.type === "heading" && b.text === "Introduction & Context:")).toBe(true);
    expect(formatted.plainText).toContain("— note.");
    expect(formatted.plainText).toContain("“spoke”");
  });

  it("applies English typography: curly quotes, apostrophes, NBSP before honorifics, jammed headings & Arabic bdi", () => {
    const raw =
      "Introduction to FatihahWhich was revealed in Makkah\nAbu Ja`far said, \"The meaning of الْحَمْدُ لِلَّهِ is praise.\" The Prophet (SAW) and Muhammad ﷺ taught this.";
    const formatted = formatTafsirText(raw, "english");

    expect(formatted.blocks[0]).toMatchObject({
      type: "heading",
      text: "Introduction to Fatihah",
    });
    expect(formatted.plainText).toContain("Ja‘far");
    expect(formatted.plainText).toContain("“The meaning");
    expect(formatted.plainText).toContain("\u00A0(SAW)");
    expect(formatted.plainText).toContain("\u00A0ﷺ");

    const para = formatted.blocks.find((b) => b.type === "paragraph" && b.text.includes("الْحَمْدُ"));
    expect(para && para.type === "paragraph").toBe(true);
    if (para && para.type === "paragraph") {
      const arabicSeg = para.inlines.find((s) => s.type === "arabic");
      expect(arabicSeg?.text).toContain("الْحَمْدُ لِلَّهِ");
    }
  });

  it("splits long English prose walls cleanly while preserving (2:255) and [al-Baqarah 2:255]", () => {
    const longWall =
      "Allah clarifies Ayat al-Kursi (2:255) in clear terms [al-Baqarah 2:255]. This verse affirms His absolute life and eternal sustenance over creation. Neither drowsiness nor slumber can overtake Him, e.g. human fatigue never touches the Creator. Everything in the heavens and earth belongs solely to Him by creation and sovereignty. No intercessor may speak before Him except after His explicit permission is granted. His comprehensive knowledge encompasses all that came before and all that follows.";
    const formatted = formatTafsirText(longWall, "english");

    const paraBlocks = formatted.blocks.filter((b) => b.type === "paragraph");
    expect(paraBlocks.length).toBeGreaterThan(1);
    expect(formatted.plainText).toContain("(2:255)");
    expect(formatted.plainText).toContain("[al-Baqarah 2:255]");
  });

  it("preserves Arabic tashkeel and Arabic punctuation (« », ، ؛ ؟) without converting to Latin", () => {
    const raw =
      '«هَذِهِ آيَةُ الْكُرْسِيِّ»؛ وَقَدْ سَأَلَهُ النَّبِيُّ ﷺ: "أَيُّ آيَةٍ أَعْظَمُ؟"، فَأَجَابَ: اللَّهُ لا إِلَهَ إِلَّا هُوَ.';
    const formatted = formatTafsirText(raw, "arabic");

    expect(formatted.plainText).toContain("«هَذِهِ آيَةُ الْكُرْسِيِّ»");
    expect(formatted.plainText).toContain("؛");
    expect(formatted.plainText).toContain("؟");
    expect(formatted.plainText).toContain("،");
    // Tashkeel must remain intact
    expect(formatted.plainText).toContain("الْكُرْسِيِّ");
    expect(formatted.plainText).not.toContain('"');
  });

  it("extracts [[...]] tahqiq footnotes, converts * * dividers, and fixes As-Saadi {ayah}/{verse} & hard wraps", () => {
    const saadiAndTabari =
      "{255} أخبر - صلى الله عليه وسلم - أن هذه الآية أعظم آيات القرآن لما\nاحتوت عليه من معاني التوحيد [[انظر تفسير الآية في سورة البقرة: ١٢٢.]] .{الله} الحي القيوم.\n\n* *\n\nقال أبو جعفر: وهو قول الجمهور.";
    const formatted = formatTafsirText(saadiAndTabari, "arabic");

    expect(formatted.plainText).not.toContain("{255}");
    expect(formatted.plainText).not.toContain("[[");
    expect(formatted.footnotes).toHaveLength(1);
    expect(formatted.footnotes[0].text).toContain("انظر تفسير الآية");
    expect(formatted.plainText).toContain("لما احتوت عليه");
    expect(formatted.plainText).toContain("﴿الله﴾");
    expect(formatted.blocks.some((b) => b.type === "divider")).toBe(true);
  });

  it("decodes &amp; last so encoded markup cannot inject tags", () => {
    expect(decodeEntities("&amp;lt;script&amp;gt;")).toBe("&lt;script&gt;");
  });
});

describe("normalize & resolveSurahAyahEntry", () => {
  it("normalizes both array and { ayahs: [...] } JSON shapes", () => {
    const fromArr = normalizeRawSurahPayload([{ surah: 1, ayah: 1, text: "A" }]);
    const fromObj = normalizeRawSurahPayload({ ayahs: [{ surah: 1, ayah: 2, text: "B" }] });
    expect(fromArr).toHaveLength(1);
    expect(fromObj).toHaveLength(1);
    expect(fromObj[0].ayah).toBe(2);
    expect(normalizeEmptyAyahsPayload([{ surah: 2, ayah: 107 }, { surah: 2, ayah: 109 }])).toEqual([
      107, 109,
    ]);
  });

  it("detects repeated-text multi-ayah ranges and covers missing empty_ayahs entries", () => {
    const ayahs = [
      { surah: 112, ayah: 1, text: "Shared Surah Al-Ikhlas commentary" },
      { surah: 112, ayah: 2, text: "Shared Surah Al-Ikhlas commentary" },
      { surah: 112, ayah: 3, text: "Shared Surah Al-Ikhlas commentary" },
      { surah: 112, ayah: 4, text: "" },
    ];
    const r1 = resolveSurahAyahEntry(ayahs, [4], 1, 4);
    expect(r1.range).toEqual({ start: 1, end: 4 });
    expect(r1.primaryAyah).toBe(1);
    expect(r1.isCoveredByOtherAyah).toBe(false);

    const r3 = resolveSurahAyahEntry(ayahs, [4], 3, 4);
    expect(r3.range).toEqual({ start: 1, end: 4 });
    expect(r3.primaryAyah).toBe(1);
    expect(r3.isCoveredByOtherAyah).toBe(true);

    const r4 = resolveSurahAyahEntry(ayahs, [4], 4, 4);
    expect(r4.range).toEqual({ start: 1, end: 4 });
    expect(r4.primaryAyah).toBe(1);
    expect(r4.isCoveredByOtherAyah).toBe(true);
    expect(r4.rawText).toBe("Shared Surah Al-Ikhlas commentary");
  });
});
