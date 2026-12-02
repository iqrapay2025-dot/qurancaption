import { describe, expect, it } from "vitest";
import {
  buildRamadanOgUrl,
  buildRamadanShareText,
  getRamadanOgDimensions,
  parseRamadanOgParams,
  sanitizeOgName,
} from "./og-params";

describe("ramadan og params validation", () => {
  it("applies safe defaults for missing or invalid allowlist parameters", () => {
    const res = parseRamadanOgParams(
      new URLSearchParams("template=evil&theme=neon&size=poster&day=999&id=bad-id"),
    );

    expect(res.template).toBe("greeting");
    expect(res.theme).toBe("dark");
    expect(res.size).toBe("square");
    expect(res.day).toBe(30); // clamped upper bound
    expect(res.id).toBe("ramadan-1");
    expect(res.name).toBe("");
  });

  it("clamps day between 1 and 30 and accepts valid templates/themes/sizes", () => {
    const low = parseRamadanOgParams(
      new URLSearchParams("template=day&theme=green&size=story&day=-12"),
    );
    expect(low.template).toBe("day");
    expect(low.theme).toBe("green");
    expect(low.size).toBe("story");
    expect(low.day).toBe(1);

    expect(getRamadanOgDimensions("square")).toEqual({ width: 1080, height: 1080 });
    expect(getRamadanOgDimensions("story")).toEqual({ width: 1080, height: 1920 });
  });

  it("accepts valid Ramadan adhkar IDs and defaults laylat to ramadan-2", () => {
    const dua = parseRamadanOgParams(new URLSearchParams("template=dua&id=ramadan-5"));
    expect(dua.template).toBe("dua");
    expect(dua.id).toBe("ramadan-5");

    const laylat = parseRamadanOgParams(new URLSearchParams("template=laylat"));
    expect(laylat.template).toBe("laylat");
    expect(laylat.id).toBe("ramadan-2");
  });

  it("strips HTML tags/control chars and clamps name to 40 chars", () => {
    const raw = `<script>alert(1)</script>   Amina\u0007   with a very long surname exceeding forty chars`;
    const cleaned = sanitizeOgName(raw);
    expect(cleaned).not.toContain("<");
    expect(cleaned).not.toContain(">");
    expect(cleaned.length).toBeLessThanOrEqual(40);
    expect(cleaned.startsWith("scriptalert(1)/script Amina")).toBe(true);
  });

  it("builds normalized URLs and share captions", () => {
    const url = buildRamadanOgUrl({
      template: "laylat",
      theme: "light",
      size: "story",
      name: "Yusuf",
    });
    expect(url).toBe("/api/og/ramadan?template=laylat&theme=light&size=story&name=Yusuf");

    const parsed = parseRamadanOgParams({ template: "day", day: "27", name: "Yusuf" });
    const text = buildRamadanShareText(parsed, "https://aayahstudio.com/ramadan");
    expect(text).toContain("Ramadan Day 27");
    expect(text).toContain("Yusuf");

    const countdownLow = parseRamadanOgParams({ template: "countdown", days: "-5" });
    expect(countdownLow.days).toBe(0);
    const countdownHigh = parseRamadanOgParams({ template: "countdown", days: "500" });
    expect(countdownHigh.days).toBe(365);

    const countdown68 = parseRamadanOgParams({ template: "countdown", days: "68" });
    expect(countdown68.days).toBe(68);
    expect(buildRamadanShareText(countdown68, "https://aayahstudio.com/ramadan")).toContain(
      "68 days until Ramadan. Prepare with Aayah Studio",
    );
  });
});
