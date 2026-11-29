export const BRAND_NAME = "Aayah Studio";
export const BRAND_TAGLINE = "Read the Quran. Create with it.";
export const BRAND_DESCRIPTION =
  "Read every surah with translation, tafsir and recitation, then turn any verses into captions and videos that are already in sync with the audio.";
export const SEO_TITLE =
  "Aayah Studio – Read the Quran, Make Quran Captions & Videos";

export type SocialPlatform = "instagram" | "x" | "tiktok";

export type SocialLink = {
  platform: SocialPlatform;
  label: string;
  handle: string;
  href: string;
};

export const SOCIAL_LINKS: SocialLink[] = [
  {
    platform: "instagram",
    label: "Instagram",
    handle: "@aayah.studio",
    href: "https://www.instagram.com/aayah.studio/",
  },
  {
    platform: "x",
    label: "X",
    handle: "@aayahstudio",
    href: "https://x.com/aayahstudio",
  },
  {
    platform: "tiktok",
    label: "TikTok",
    handle: "@aayahstudio",
    href: "https://tiktok.com/@aayahstudio",
  },
];
