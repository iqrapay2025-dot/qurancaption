import { getAdhkarByCategory } from "@/lib/adhkar/data";
import { getRamadanState } from "./dates";

export const RAMADAN_OG_TEMPLATES = [
  "greeting",
  "ayah",
  "day",
  "dua",
  "laylat",
  "countdown",
] as const;
export const RAMADAN_OG_THEMES = ["light", "dark", "green"] as const;
export const RAMADAN_OG_SIZES = ["square", "story"] as const;

export type RamadanOgTemplate = (typeof RAMADAN_OG_TEMPLATES)[number];
export type RamadanOgTheme = (typeof RAMADAN_OG_THEMES)[number];
export type RamadanOgSize = (typeof RAMADAN_OG_SIZES)[number];

export interface RamadanOgParams {
  template: RamadanOgTemplate;
  theme: RamadanOgTheme;
  size: RamadanOgSize;
  day: number;
  days: number;
  id: string;
  name: string;
}

const VALID_TEMPLATE_SET = new Set<string>(RAMADAN_OG_TEMPLATES);
const VALID_THEME_SET = new Set<string>(RAMADAN_OG_THEMES);
const VALID_SIZE_SET = new Set<string>(RAMADAN_OG_SIZES);

function getValidRamadanDuaIds(): Set<string> {
  return new Set(getAdhkarByCategory("ramadan").map((item) => item.id));
}

function readParam(
  input: URLSearchParams | Record<string, string | string[] | null | undefined>,
  key: string,
): string | null {
  if (input instanceof URLSearchParams) {
    return input.get(key);
  }
  const val = input[key];
  if (Array.isArray(val)) return typeof val[0] === "string" ? val[0] : null;
  return typeof val === "string" ? val : null;
}

/**
 * Strip HTML angle brackets & control characters, collapse whitespace, and cap at 40 chars.
 */
export function sanitizeOgName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[<>]/g, "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40)
    .trim();
}

export function getRamadanOgDimensions(size: RamadanOgSize): { width: number; height: number } {
  return size === "story" ? { width: 1080, height: 1920 } : { width: 1080, height: 1080 };
}

/**
 * Strictly parse and clamp query parameters for GET /api/og/ramadan.
 */
export function parseRamadanOgParams(
  input: URLSearchParams | Record<string, string | string[] | null | undefined>,
): RamadanOgParams {
  const rawTemplate = (readParam(input, "template") ?? "").trim().toLowerCase();
  const template: RamadanOgTemplate = VALID_TEMPLATE_SET.has(rawTemplate)
    ? (rawTemplate as RamadanOgTemplate)
    : "greeting";

  const rawTheme = (readParam(input, "theme") ?? "").trim().toLowerCase();
  const theme: RamadanOgTheme = VALID_THEME_SET.has(rawTheme)
    ? (rawTheme as RamadanOgTheme)
    : "dark";

  const rawSize = (readParam(input, "size") ?? "").trim().toLowerCase();
  const size: RamadanOgSize = VALID_SIZE_SET.has(rawSize)
    ? (rawSize as RamadanOgSize)
    : "square";

  const rawDay = readParam(input, "day");
  const parsedDay = rawDay !== null && rawDay.trim() !== "" ? Number(rawDay) : NaN;
  const day = Number.isFinite(parsedDay)
    ? Math.max(1, Math.min(30, Math.round(parsedDay)))
    : 1;

  const rawDays = readParam(input, "days");
  const parsedDays = rawDays !== null && rawDays.trim() !== "" ? Number(rawDays) : NaN;
  const defaultDays = Math.max(0, Math.min(365, getRamadanState(new Date(), 0).daysUntilRamadan));
  const days = Number.isFinite(parsedDays)
    ? Math.max(0, Math.min(365, Math.round(parsedDays)))
    : defaultDays;

  const validDuaIds = getValidRamadanDuaIds();
  const rawId = (readParam(input, "id") ?? "").trim();
  const defaultDuaId = template === "laylat" ? "ramadan-2" : "ramadan-1";
  const id = validDuaIds.has(rawId) ? rawId : defaultDuaId;

  const name = sanitizeOgName(readParam(input, "name"));

  return { template, theme, size, day, days, id, name };
}

export function buildRamadanOgUrl(params: Partial<RamadanOgParams>): string {
  const sp = new URLSearchParams();
  const normalized = parseRamadanOgParams({
    template: params.template ?? "greeting",
    theme: params.theme ?? "dark",
    size: params.size ?? "square",
    day: params.day !== undefined ? String(params.day) : "1",
    days: params.days !== undefined ? String(params.days) : undefined,
    id: params.id ?? "ramadan-1",
    name: params.name ?? "",
  });

  sp.set("template", normalized.template);
  sp.set("theme", normalized.theme);
  sp.set("size", normalized.size);
  if (normalized.template === "day") {
    sp.set("day", String(normalized.day));
  }
  if (normalized.template === "countdown" && params.days !== undefined) {
    sp.set("days", String(normalized.days));
  }
  if (normalized.template === "dua") {
    sp.set("id", normalized.id);
  }
  if (normalized.name) {
    sp.set("name", normalized.name);
  }

  return `/api/og/ramadan?${sp.toString()}`;
}

export function buildRamadanShareText(params: RamadanOgParams, shareUrl: string): string {
  const fromLine = params.name ? ` — Shared by ${params.name}` : "";
  switch (params.template) {
    case "countdown": {
      if (params.days <= 0) {
        return `Ramadan Mubarak! Prepare your reading & routine with Aayah Studio${fromLine}: ${shareUrl}`;
      }
      if (params.days === 1) {
        return `Ramadan begins tomorrow! Prepare with Aayah Studio${fromLine}: ${shareUrl}`;
      }
      return `${params.days} days until Ramadan. Prepare with Aayah Studio${fromLine}: ${shareUrl}`;
    }
    case "ayah":
      return `O you who have believed, decreed upon you is fasting... (Surah Al-Baqarah 2:183)${fromLine}\n\nReflect & prepare on Aayah Studio: ${shareUrl}`;
    case "day":
      return `Ramadan Day ${params.day} · Track Suhoor, Iftar, Khatam & Adhkar on Aayah Studio${fromLine}: ${shareUrl}`;
    case "dua":
      return `Authentic Ramadan Du'a${fromLine} · Read & track on Aayah Studio: ${shareUrl}`;
    case "laylat":
      return `Seeking Laylat al-Qadr in the Last 10 Nights: "Allahumma innaka 'afuwwun tuhibbul-'afwa fa'fu 'anni."${fromLine}\n\n${shareUrl}`;
    case "greeting":
    default:
      return `Ramadan Mubarak${params.name ? ` from ${params.name}` : ""}! Suhoor, Iftar, Khatam & Adhkar on Aayah Studio: ${shareUrl}`;
  }
}
