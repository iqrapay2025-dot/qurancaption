export interface SpokenSegment {
  id: string;
  text: string;
  lang: "en-US" | "ar-SA";
  kind: "title" | "heading" | "paragraph" | "quote" | "list";
}

const ARABIC_CHAR_RE = /[\u0600-\u06FF]/g;
const WORD_CHAR_RE = /[\p{L}\p{N}]/gu;

export function detectSegmentLanguage(text: string): "en-US" | "ar-SA" {
  const letters = text.match(WORD_CHAR_RE);
  if (!letters || letters.length === 0) return "en-US";
  const arabic = text.match(ARABIC_CHAR_RE);
  const ratio = (arabic?.length ?? 0) / letters.length;
  return ratio >= 0.35 ? "ar-SA" : "en-US";
}

function splitLongClause(clause: string, maxChars: number): string[] {
  const cleaned = clause.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChars) return [cleaned];

  const pieces = cleaned.split(/(?<=[,;،؛:])\s+/);
  if (pieces.length > 1) {
    const out: string[] = [];
    let current = "";
    for (const p of pieces) {
      if (p.length > maxChars) {
        if (current) {
          out.push(current);
          current = "";
        }
        out.push(...splitByWords(p, maxChars));
      } else if (!current) {
        current = p;
      } else if (current.length + 1 + p.length <= maxChars) {
        current = `${current} ${p}`;
      } else {
        out.push(current);
        current = p;
      }
    }
    if (current) out.push(current);
    return out;
  }

  return splitByWords(cleaned, maxChars);
}

function splitByWords(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let current = "";
  for (const w of words) {
    if (w.length > maxChars) {
      if (current) {
        out.push(current);
        current = "";
      }
      for (let i = 0; i < w.length; i += maxChars) {
        out.push(w.slice(i, i + maxChars));
      }
    } else if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current = `${current} ${w}`;
    } else {
      out.push(current);
      current = w;
    }
  }
  if (current) out.push(current);
  return out;
}

export function splitTextForSpeech(text: string, maxChars = 220): string[] {
  const normalized = typeof text === "string" ? text.replace(/\s+/g, " ").trim() : "";
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  const sentences = normalized
    .split(/(?<=[.!?؟۔])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length <= 1) {
    return splitLongClause(normalized, maxChars);
  }

  const out: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    if (sentence.length > maxChars) {
      if (current) {
        out.push(current);
        current = "";
      }
      out.push(...splitLongClause(sentence, maxChars));
    } else if (!current) {
      current = sentence;
    } else if (current.length + 1 + sentence.length <= maxChars) {
      current = `${current} ${sentence}`;
    } else {
      out.push(current);
      current = sentence;
    }
  }
  if (current) out.push(current);
  return out;
}

function collectInlineText(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const record = node as Record<string, unknown>;
  if (record.type === "linebreak") return " ";
  const parts: string[] = [];
  if (typeof record.text === "string" && record.text.length > 0) {
    parts.push(record.text);
  }
  if (Array.isArray(record.children)) {
    for (const child of record.children) {
      const t = collectInlineText(child);
      if (t) parts.push(t);
    }
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

function walkLexicalBlocks(
  node: unknown,
  out: Array<{ kind: SpokenSegment["kind"]; text: string }>
) {
  if (!node || typeof node !== "object") return;
  const record = node as Record<string, unknown>;
  const type = typeof record.type === "string" ? record.type : "";

  if (type === "heading" || type === "paragraph" || type === "quote" || type === "listitem") {
    const kind: SpokenSegment["kind"] =
      type === "heading"
        ? "heading"
        : type === "quote"
          ? "quote"
          : type === "listitem"
            ? "list"
            : "paragraph";
    const text = collectInlineText(record);
    if (text) {
      out.push({ kind, text });
    }
    return;
  }

  if (Array.isArray(record.children)) {
    for (const child of record.children) {
      walkLexicalBlocks(child, out);
    }
  }
  if (record.root && typeof record.root === "object") {
    walkLexicalBlocks(record.root, out);
  }
}

export function extractSpokenSegmentsFromLexical(
  title: string,
  excerpt: string,
  content: unknown
): SpokenSegment[] {
  const segments: SpokenSegment[] = [];
  let seq = 0;

  const pushChunks = (rawText: string, kind: SpokenSegment["kind"]) => {
    const chunks = splitTextForSpeech(rawText);
    for (const chunk of chunks) {
      segments.push({
        id: `seg-${++seq}`,
        text: chunk,
        lang: detectSegmentLanguage(chunk),
        kind,
      });
    }
  };

  const cleanTitle = typeof title === "string" ? title.replace(/\s+/g, " ").trim() : "";
  if (cleanTitle) {
    pushChunks(cleanTitle, "title");
  }

  const blocks: Array<{ kind: SpokenSegment["kind"]; text: string }> = [];
  walkLexicalBlocks(content, blocks);

  const cleanExcerpt = typeof excerpt === "string" ? excerpt.replace(/\s+/g, " ").trim() : "";
  const firstBodyNorm = blocks[0]?.text.toLowerCase() ?? "";
  if (cleanExcerpt && !firstBodyNorm.startsWith(cleanExcerpt.toLowerCase().slice(0, 40))) {
    pushChunks(cleanExcerpt, "paragraph");
  }

  for (const block of blocks) {
    pushChunks(block.text, block.kind);
  }

  return segments;
}

export function estimateSpokenDurationSeconds(
  segments: SpokenSegment[],
  rate = 1
): number {
  if (!segments.length) return 0;
  const words = segments.reduce(
    (sum, s) => sum + s.text.split(/\s+/).filter(Boolean).length,
    0
  );
  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : 1;
  // ~155 spoken words per minute at 1.0x
  return Math.max(1, Math.round((words / (155 * safeRate)) * 60));
}

export function formatSpokenDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

export function pickBestSpeechVoice(
  voices: SpeechSynthesisVoice[],
  lang: "en-US" | "ar-SA",
  preferredVoiceURI?: string | null
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const prefix = lang.slice(0, 2).toLowerCase();

  if (preferredVoiceURI) {
    const preferred = voices.find((v) => v.voiceURI === preferredVoiceURI);
    if (preferred && preferred.lang.toLowerCase().startsWith(prefix)) {
      return preferred;
    }
  }

  const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
  if (!matching.length) return null;

  const exact = matching.filter((v) => v.lang.toLowerCase() === lang.toLowerCase());
  const pool = exact.length ? exact : matching;

  const natural = pool.find((v) => /natural|neural|google|samantha|enhanced/i.test(v.name));
  if (natural) return natural;

  const local = pool.find((v) => v.localService);
  return local ?? pool[0] ?? null;
}
