export type BlogCategoryValue = "guides" | "quran" | "hifz" | "adhkar" | "studio";

export const BLOG_CATEGORIES: {
  value: BlogCategoryValue;
  label: string;
  description: string;
}[] = [
  { value: "guides", label: "Guides & Tutorials", description: "Step-by-step walkthroughs" },
  { value: "quran", label: "Quran Reflections", description: "Surah & ayah insights" },
  { value: "hifz", label: "Hifz & Memorization", description: "Retention methods & routines" },
  { value: "adhkar", label: "Adhkar & Sunnah", description: "Daily remembrance guides" },
  { value: "studio", label: "Caption Studio Tips", description: "Editing & video export workflows" },
];

export function slugifyTitle(input: string): string {
  if (!input || typeof input !== "string") return "";
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

export function extractPlainTextFromLexical(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const record = node as Record<string, unknown>;
  const parts: string[] = [];

  if (typeof record.text === "string" && record.text.trim()) {
    parts.push(record.text);
  }
  if (Array.isArray(record.children)) {
    for (const child of record.children) {
      const childText = extractPlainTextFromLexical(child);
      if (childText) parts.push(childText);
    }
  }
  if (record.root && typeof record.root === "object") {
    const rootText = extractPlainTextFromLexical(record.root);
    if (rootText) parts.push(rootText);
  }

  return parts.join(" ").replace(/\s+/g, " ").trim();
}

export function estimateReadingTimeMinutes(lexicalOrText: unknown): number {
  const plain =
    typeof lexicalOrText === "string"
      ? lexicalOrText.trim()
      : extractPlainTextFromLexical(lexicalOrText);
  if (!plain) return 1;
  const words = plain.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.min(60, Math.ceil(words / 200)));
}

export function getCategoryLabel(value?: string | null): string {
  const found = BLOG_CATEGORIES.find((c) => c.value === value);
  return found ? found.label : "Article";
}

export function sanitizeRelatedHref(href?: string | null): string | null {
  if (!href || typeof href !== "string") return null;
  const trimmed = href.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  if (/^https:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return null;
}
