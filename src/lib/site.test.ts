import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { siteUrl } from "./site";

describe("siteUrl", () => {
  let origSiteUrl: string | undefined;
  let origVercelProd: string | undefined;

  beforeEach(() => {
    origSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
    origVercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  });

  afterEach(() => {
    if (origSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = origSiteUrl;
    if (origVercelProd === undefined) delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    else process.env.VERCEL_PROJECT_PRODUCTION_URL = origVercelProd;
  });

  it("accepts any valid custom https or http domain in NEXT_PUBLIC_SITE_URL", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://www.custom-quran-app.org/";
    expect(siteUrl()).toBe("https://www.custom-quran-app.org");
  });

  it("falls back to VERCEL_PROJECT_PRODUCTION_URL or default host when unset", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "custom.vercel.app";
    expect(siteUrl()).toBe("https://custom.vercel.app");

    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    expect(siteUrl()).toBe("https://aayahstudio.vercel.app");
  });
});
