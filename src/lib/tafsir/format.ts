import type { TafsirLanguage } from "./editions";

export type TafsirInlineSegment =
  | { type: "text"; text: string }
  | { type: "arabic"; text: string }
  | { type: "quranRef"; text: string }
  | { type: "footnoteRef"; id: number };

export type TafsirBlock =
  | { type: "heading"; level: 3 | 4; text: string; inlines: TafsirInlineSegment[] }
  | { type: "paragraph"; text: string; inlines: TafsirInlineSegment[] }
  | {
      type: "blockquote";
      kind: "quran" | "hadith" | "report";
      text: string;
      arabicVerse?: string;
      inlines: TafsirInlineSegment[];
    }
  | { type: "list"; items: { text: string; inlines: TafsirInlineSegment[] }[] }
  | { type: "divider" };

export interface TafsirFootnote {
  id: number;
  text: string;
}

export interface FormattedTafsir {
  language: TafsirLanguage;
  blocks: TafsirBlock[];
  footnotes: TafsirFootnote[];
  plainText: string;
  charCount: number;
}

export interface RawSurahAyah {
  surah: number;
  ayah: number;
  text: string;
}

export interface AyahRangeResolution {
  requestedAyah: number;
  range: { start: number; end: number };
  primaryAyah: number;
  isCoveredByOtherAyah: boolean;
  rawText: string;
}

const FN_TOKEN_RE = /\uE000FN:(\d+)\uE001/g;
const ARABIC_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
const ARABIC_INLINE_RUN_RE =
  /([\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF﴿][\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\s﴿﴾«»،؛؟.\-]*[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED﴾]|[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF])/g;

const DANGEROUS_CONTAINER_TAGS =
  /<(script|style|iframe|object|embed|svg|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const DANGEROUS_UNCLOSED_TAGS = /<(script|style|iframe|object|embed|svg|noscript|template)\b[^>]*>[\s\S]*$/gi;
const HTML_COMMENT_RE = /<!--[\s\S]*?-->/g;
const DANGEROUS_SCHEME_RE = /\b(?:javascript|vbscript|data\s*:\s*text\/html)\s*:/gi;

const ALLOWED_HTML_TAGS = new Set(["p", "br", "strong", "em", "blockquote", "sup", "span"]);

/**
 * Strictly sanitize HTML using an allowlist (only p, br, strong, em, blockquote, sup, span[dir,lang]).
 * Strips script/style/iframe/svg containers, event handlers, and javascript: URIs.
 */
export function sanitizeTafsirHtml(raw: string): string {
  if (!raw || typeof raw !== "string") return "";

  let s = raw
    .replace(HTML_COMMENT_RE, "")
    .replace(DANGEROUS_CONTAINER_TAGS, "")
    .replace(DANGEROUS_UNCLOSED_TAGS, "");

  s = s.replace(/<(\/?)\s*([a-zA-Z0-9-]+)([^>]*)>/g, (full, slash: string, rawTag: string, attrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_HTML_TAGS.has(tag)) {
      return "";
    }
    if (slash) {
      return tag === "br" ? "" : `</${tag}>`;
    }
    if (tag === "br") {
      return "<br />";
    }
    if (tag === "span") {
      const safeAttrs: string[] = [];
      const dirMatch = /\bdir\s*=\s*(?:"(ltr|rtl|auto)"|'(ltr|rtl|auto)'|(ltr|rtl|auto))/i.exec(attrs);
      if (dirMatch) {
        const dirVal = (dirMatch[1] || dirMatch[2] || dirMatch[3]).toLowerCase();
        safeAttrs.push(`dir="${dirVal}"`);
      }
      const langMatch =
        /\blang\s*=\s*(?:"([a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})?)"|'([a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})?)')/i.exec(
          attrs,
        );
      if (langMatch) {
        const langVal = (langMatch[1] || langMatch[2]).toLowerCase();
        safeAttrs.push(`lang="${langVal}"`);
      }
      return safeAttrs.length > 0 ? `<span ${safeAttrs.join(" ")}>` : "<span>";
    }
    return `<${tag}>`;
  });

  return s.replace(DANGEROUS_SCHEME_RE, "");
}

/** Decode HTML named and numeric entities safely (decoding &amp; last). */
export function decodeEntities(input: string): string {
  if (!input || typeof input !== "string") return "";
  return input
    .replace(/&quot;/gi, '"')
    .replace(/&(apos|#39|#x27);/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/&hellip;/gi, "…")
    .replace(/&ndash;/gi, "–")
    .replace(/&mdash;/gi, "—")
    .replace(/&lsquo;/gi, "‘")
    .replace(/&rsquo;/gi, "’")
    .replace(/&ldquo;/gi, "“")
    .replace(/&rdquo;/gi, "”")
    .replace(/&laquo;/gi, "«")
    .replace(/&raquo;/gi, "»")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      if (!Number.isInteger(n) || (n < 32 && n !== 9 && n !== 10) || n > 0x10ffff) return "";
      try {
        return String.fromCodePoint(n);
      } catch {
        return "";
      }
    })
    .replace(/&#x([0-9a-fA-F]+);/gi, (_, hex) => {
      const n = parseInt(hex, 16);
      if (!Number.isInteger(n) || (n < 32 && n !== 9 && n !== 10) || n > 0x10ffff) return "";
      try {
        return String.fromCodePoint(n);
      } catch {
        return "";
      }
    })
    .replace(/&amp;/gi, "&");
}

function htmlToStructuredPlainText(raw: string): string {
  const preCleaned = raw
    .replace(HTML_COMMENT_RE, "")
    .replace(DANGEROUS_CONTAINER_TAGS, "")
    .replace(DANGEROUS_UNCLOSED_TAGS, "");

  // Convert structural tags BEFORE decoding entities so encoded `<script>` becomes inert literal text
  let s = preCleaned
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|tr|blockquote)>/gi, "\n\n")
    .replace(/<(p|div|h[1-6]|tr|blockquote)[^>]*>/gi, "\n\n")
    .replace(/<li[^>]*>/gi, "\n• ")
    .replace(/<[^>]+>/g, "");

  s = decodeEntities(s);

  // Strip dangerous executable containers if revealed after entity decoding, neutralize URI schemes
  s = s
    .replace(DANGEROUS_CONTAINER_TAGS, "")
    .replace(DANGEROUS_UNCLOSED_TAGS, "")
    .replace(DANGEROUS_SCHEME_RE, "")
    .replace(/\uFEFF/g, "")
    .replace(/\r\n?/g, "\n");
  return s;
}

function polishEnglishSegment(segment: string): string {
  if (!segment || ARABIC_CHAR_RE.test(segment)) {
    return segment;
  }

  let s = segment;
  // Convert transliteration backtick (`) before/inside Latin words into curved left single quote (‘)
  s = s.replace(/(^|[\s(\[“"])`([A-Za-z])/g, "$1‘$2");
  s = s.replace(/([A-Za-z])`([A-Za-z])/g, "$1‘$2");

  // Collapse multiple spaces
  s = s.replace(/[ \t]{2,}/g, " ");

  // Em/en dash formatting
  s = s.replace(/\s+--\s+/g, " — ").replace(/([A-Za-z0-9\)])--([A-Za-z0-9\(])/g, "$1—$2");

  // Smart double quotes
  s = s.replace(/(^|[\s(\[—–])"([^\s"])/g, "$1“$2");
  s = s.replace(/"/g, "”");

  // Smart apostrophes & single quotes
  s = s.replace(/([A-Za-z0-9])'([A-Za-z0-9])/g, "$1’$2");
  s = s.replace(/([A-Za-z0-9])'(?=[\s.,;:!?)\]”—]|$)/g, "$1’");
  s = s.replace(/(^|[\s(\[“—–])'([^\s'])/g, "$1‘$2");
  s = s.replace(/'/g, "’");

  return s;
}

function polishEnglishTextPreservingArabic(text: string): string {
  const parts = text.split(/(\uE000FN:\d+\uE001)/g);
  const joined = parts
    .map((part) => {
      if (part.startsWith("\uE000FN:")) return part;
      const runs = part.split(ARABIC_INLINE_RUN_RE);
      return runs
        .map((run) => {
          if (!run) return "";
          if (ARABIC_CHAR_RE.test(run)) return run;
          return polishEnglishSegment(run);
        })
        .join("");
    })
    .join("");
  // Insert non-breaking space before honorifics across Latin/Arabic segment boundaries
  return joined.replace(/ (ﷺ|\((?:SAW|AS|RA|pbuh|s)\))/g, "\u00A0$1");
}

function normalizeArabicPunctuationAndSpacing(text: string): string {
  let s = text;
  // Convert {Quran} curly brace citations (As-Saadi) into ornate Quran parens ﴿...﴾
  s = s.replace(/\{([^{}\n]*[\u0600-\u06FF][^{}\n]*)\}/g, (_, inner: string) => `﴿${inner.trim()}﴾`);
  // Fix missing spaces before ornate parens or quotes: "وهي:صفات.{الرحمن" -> "وهي: صفات. ﴿الرحمن"
  s = s.replace(/([.:،؛!؟])(﴿)/g, "$1 $2");
  s = s.replace(/(﴾)([\u0600-\u06FF])/g, "$1 $2");
  s = s.replace(/(:)([\u0600-\u06FF«])/g, "$1 $2");
  // Replace ASCII double-quoted Arabic segments with Arabic guillemets «...»
  s = s.replace(/"([^"\n]{2,360})"/g, "«$1»");
  // Collapse horizontal multiple spaces cleanly without touching diacritics
  s = s.replace(/[ \t]{2,}/g, " ");
  // Clean spacing around Arabic punctuation
  s = s.replace(/ +([،؛؟])/g, "$1");
  return s.trim();
}

function splitIntoSentencesSafe(text: string, isArabic: boolean): string[] {
  const sentences: string[] = [];
  let current = "";
  let inParen = 0;
  let inBracket = 0;
  let inDoubleQuote = false;
  let inGuillemet = false;
  let inOrnateParen = false;

  const len = text.length;
  for (let i = 0; i < len; i++) {
    const ch = text[i];
    const prev = i > 0 ? text[i - 1] : "";
    const next = i + 1 < len ? text[i + 1] : "";

    if (ch === "(") inParen++;
    else if (ch === ")" && inParen > 0) inParen--;
    else if (ch === "[") inBracket++;
    else if (ch === "]" && inBracket > 0) inBracket--;
    else if (ch === '"' || ch === "“" || ch === "”") inDoubleQuote = !inDoubleQuote;
    else if (ch === "«") inGuillemet = true;
    else if (ch === "»") inGuillemet = false;
    else if (ch === "﴿") inOrnateParen = true;
    else if (ch === "﴾") inOrnateParen = false;

    current += ch;

    const isEnder = ch === "." || ch === "?" || ch === "!" || ch === "؟" || ch === "۔" || ch === "।";

    if (isEnder && inParen === 0 && inBracket === 0 && !inDoubleQuote && !inGuillemet && !inOrnateParen) {
      const isAbbr = !isArabic && /\b(e\.g|i\.e|etc|vs|vol|no|dr|mr|mrs|prof|b|d)\.$/i.test(current.trim());
      const isDecimal = /\d$/.test(prev) && /^\d/.test(next);

      if (!isAbbr && !isDecimal) {
        if (
          next === " " ||
          next === "\n" ||
          next === "\t" ||
          next === '"' ||
          next === "'" ||
          next === "”" ||
          next === "’" ||
          next === "»" ||
          next === ")" ||
          next === "\uE000" ||
          i === len - 1
        ) {
          if (next === '"' || next === "'" || next === "”" || next === "’" || next === "»" || next === ")") {
            current += next;
            i++;
          }
          if (current.trim().length > 0) {
            sentences.push(current.trim());
            current = "";
          }
        }
      }
    }
  }

  if (current.trim().length > 0) {
    sentences.push(current.trim());
  }

  return sentences;
}

function splitLongParagraph(block: string, isArabic: boolean): string[] {
  const maxLen = isArabic ? 520 : 420;
  const targetLen = isArabic ? 400 : 340;
  const maxSentences = isArabic ? 3 : 4;

  if (block.length <= maxLen) return [block];

  const sentences = splitIntoSentencesSafe(block, isArabic);
  if (sentences.length <= 1) return [block];

  const paras: string[] = [];
  let cur = "";
  let count = 0;

  for (const sent of sentences) {
    if (!cur) {
      cur = sent;
      count = 1;
    } else if (count >= maxSentences || cur.length + sent.length + 1 > targetLen) {
      paras.push(cur.trim());
      cur = sent;
      count = 1;
    } else {
      cur += " " + sent;
      count++;
    }
  }
  if (cur.trim()) paras.push(cur.trim());
  return paras;
}

function isDividerLine(line: string): boolean {
  const t = line.trim();
  return /^\*(\s*\*)+$/.test(t) || /^-{3,}$/.test(t);
}

function isBulletLine(line: string): boolean {
  return /^(?:•|\-|\–)\s+/.test(line.trim());
}

function isStandaloneArabicLine(line: string): boolean {
  const t = line.trim();
  return t.length > 0 && ARABIC_CHAR_RE.test(t) && !/[A-Za-z]/.test(t);
}

function isHeadingBlock(line: string, language: TafsirLanguage): boolean {
  const t = line.replace(/\uE000FN:\d+\uE001/g, "").trim();
  if (!t || t.length > 95) return false;
  if (isBulletLine(t) || isDividerLine(t)) return false;
  if (/^[«"“]/.test(t)) return false;

  if (language === "arabic") {
    if (/^\[[^\]]{2,80}\]$/.test(t)) return true;
    if (/^(?:تسمية السورة|من مقاصد السورة|وهي مكية|وهي مدنية|القول في تأويل)/.test(t)) return true;
    if (/^فِيهَا\s+.+\s+مَسْأَلَةً:?$/.test(t)) return true;
    if (t.endsWith(":") && t.length <= 75 && !t.includes("«") && !/قَالَ\s/.test(t)) return true;
    return false;
  }

  if (/^#{1,4}\s+/.test(t)) return true;
  if (t.endsWith(":")) return true;
  if (
    t.length <= 80 &&
    !isStandaloneArabicLine(t) &&
    /^[A-Z]/.test(t) &&
    !/[.,!?؛،۔”’»]$/.test(t) &&
    t.split(/\s+/).length <= 12
  ) {
    return true;
  }
  return false;
}

function isQuoteBlock(line: string, language: TafsirLanguage): "quran" | "hadith" | "report" | null {
  const t = line.replace(/\uE000FN:\d+\uE001/g, "").trim();
  if (!t) return null;

  if (language === "english") {
    if (isStandaloneArabicLine(t)) return "quran";
    if (
      (t.startsWith("«") && t.endsWith("»")) ||
      (t.startsWith("“") && t.endsWith("”") && t.length >= 24) ||
      (t.startsWith('"') && t.endsWith('"') && t.length >= 24)
    ) {
      return /Allah|Prophet|Messenger|said:/i.test(t) ? "hadith" : "report";
    }
    return null;
  }

  if (/^﴿[\s\S]{3,400}﴾[.:؛،]?$/.test(t)) return "quran";
  if (t.startsWith("«") && t.endsWith("»") && t.length >= 15) return "hadith";
  return null;
}

function parseInlines(text: string, language: TafsirLanguage): TafsirInlineSegment[] {
  const out: TafsirInlineSegment[] = [];
  const fnParts = text.split(/(\uE000FN:\d+\uE001)/g);

  for (const part of fnParts) {
    if (!part) continue;
    const fnMatch = /^\uE000FN:(\d+)\uE001$/.exec(part);
    if (fnMatch) {
      out.push({ type: "footnoteRef", id: Number(fnMatch[1]) });
      continue;
    }

    if (language === "arabic") {
      const quranParts = part.split(/(﴿[^﴿﴾]{2,500}﴾)/g);
      for (const qp of quranParts) {
        if (!qp) continue;
        if (qp.startsWith("﴿") && qp.endsWith("﴾")) {
          out.push({ type: "quranRef", text: qp });
        } else {
          out.push({ type: "text", text: qp });
        }
      }
      continue;
    }

    const runs = part.split(ARABIC_INLINE_RUN_RE);
    for (const run of runs) {
      if (!run) continue;
      if (ARABIC_CHAR_RE.test(run)) {
        out.push({ type: "arabic", text: run.trim() });
      } else {
        out.push({ type: "text", text: run });
      }
    }
  }

  return out;
}

function stripMarkersForPlainText(text: string): string {
  return text.replace(FN_TOKEN_RE, "[$1]");
}

/**
 * Normalize and structure raw tafsir text (plain text or HTML) into clean typed blocks and footnotes.
 */
export function formatTafsirText(raw: string, language: TafsirLanguage): FormattedTafsir {
  if (!raw || typeof raw !== "string") {
    return { language, blocks: [], footnotes: [], plainText: "", charCount: 0 };
  }

  let s = htmlToStructuredPlainText(raw);

  // Extract inline tahqiq footnotes `[[...]]`
  const footnotes: TafsirFootnote[] = [];
  const footnoteIndex = new Map<string, number>();

  s = s.replace(/\[\[([\s\S]*?)\]\]/g, (_, rawNote: string) => {
    const cleanNote =
      language === "arabic"
        ? normalizeArabicPunctuationAndSpacing(rawNote.replace(/\s+/g, " ").trim())
        : polishEnglishTextPreservingArabic(rawNote.replace(/\s+/g, " ").trim());
    if (!cleanNote) return "";
    let id = footnoteIndex.get(cleanNote);
    if (!id) {
      id = footnotes.length + 1;
      footnoteIndex.set(cleanNote, id);
      footnotes.push({ id, text: cleanNote });
    }
    return `\uE000FN:${id}\uE001`;
  });

  // Clean stray space before punctuation left after extracting footnotes
  s = s.replace(/ +([.,،؛:!?؟])/g, "$1");

  if (language === "arabic") {
    // Strip leading `{255}` / `{1 ـ 5}` ayah prefix common in As-Saadi
    s = s.replace(/^\{\s*\d+(?:\s*[ـ\-–]\s*\d+)?\s*\}\s*/, "");

    // Line-level pass: join hard-wrapped mid-sentence newlines while keeping headings/bullets/breaks
    const lines = s.split("\n");
    const stitched: string[] = [];
    for (const line of lines) {
      const t = line.trim();
      if (!t) {
        stitched.push("");
        continue;
      }
      if (isDividerLine(t) || isBulletLine(t) || isHeadingBlock(t, "arabic")) {
        if (stitched.length > 0 && stitched[stitched.length - 1] !== "") stitched.push("");
        stitched.push(t);
        stitched.push("");
        continue;
      }
      const prev = stitched[stitched.length - 1];
      if (!prev) {
        stitched.push(t);
      } else if (/[.:!?؟،؛»﴾]$/.test(prev.replace(FN_TOKEN_RE, "").trim())) {
        stitched.push("");
        stitched.push(t);
      } else {
        stitched[stitched.length - 1] = `${prev} ${t}`;
      }
    }

    // Rejoin mid-phrase broken double newlines (`ar-tafsir-ibn-kathir`)
    const rawParas = stitched
      .join("\n")
      .split(/\n{2,}/)
      .map((b) => normalizeArabicPunctuationAndSpacing(b))
      .filter(Boolean);

    const merged: string[] = [];
    for (const block of rawParas) {
      const prev = merged[merged.length - 1];
      const prevNoFn = prev ? prev.replace(FN_TOKEN_RE, "").trim() : "";
      if (
        prev &&
        !isDividerLine(prev) &&
        !isDividerLine(block) &&
        !isHeadingBlock(prev, "arabic") &&
        !isHeadingBlock(block, "arabic") &&
        !isBulletLine(prev) &&
        !isBulletLine(block) &&
        !/^[«﴿\[]/.test(block) &&
        prevNoFn.length > 0 &&
        !/[.!؟:۔»﴾]$/.test(prevNoFn)
      ) {
        merged[merged.length - 1] = `${prev} ${block}`;
      } else {
        merged.push(block);
      }
    }

    const splitBlocks = merged.flatMap((b) =>
      isHeadingBlock(b, "arabic") || isBulletLine(b) || isDividerLine(b)
        ? [b]
        : splitLongParagraph(b, true),
    );

    const blocks = buildBlocksFromStrings(splitBlocks, "arabic");
    return finalizeFormattedTafsir("arabic", blocks, footnotes);
  }

  // English formatting path
  // Separate jammed headings ("FatihahWhich was revealed") on non-Arabic portions
  s = s.replace(/([a-z\)\]])([A-Z][a-z]{2,})/g, "$1\n\n$2");

  const enLines = s.split("\n");
  const enStitched: string[] = [];
  for (const line of enLines) {
    const t = line.trim();
    if (!t) {
      enStitched.push("");
      continue;
    }
    if (
      isDividerLine(t) ||
      isBulletLine(t) ||
      isHeadingBlock(t, "english") ||
      isStandaloneArabicLine(t) ||
      /^[«"“]/.test(t)
    ) {
      if (enStitched.length > 0 && enStitched[enStitched.length - 1] !== "") enStitched.push("");
      enStitched.push(t);
      if (isHeadingBlock(t, "english") || isStandaloneArabicLine(t) || isDividerLine(t)) {
        enStitched.push("");
      }
      continue;
    }
    const prev = enStitched[enStitched.length - 1];
    if (!prev) {
      enStitched.push(t);
    } else if (/[.:!?»”]$/.test(prev.replace(FN_TOKEN_RE, "").trim()) && prev.length > 260) {
      enStitched.push("");
      enStitched.push(t);
    } else {
      enStitched[enStitched.length - 1] = `${prev} ${t}`;
    }
  }

  const rawEnParas = enStitched
    .join("\n")
    .split(/\n{2,}/)
    .map((b) => polishEnglishTextPreservingArabic(b.trim()))
    .filter(Boolean);

  const splitEnBlocks = rawEnParas.flatMap((b) =>
    isHeadingBlock(b, "english") || isBulletLine(b) || isDividerLine(b) || isStandaloneArabicLine(b)
      ? [b]
      : splitLongParagraph(b, false),
  );

  const blocks = buildBlocksFromStrings(splitEnBlocks, "english");
  return finalizeFormattedTafsir("english", blocks, footnotes);
}

function buildBlocksFromStrings(items: string[], language: TafsirLanguage): TafsirBlock[] {
  const blocks: TafsirBlock[] = [];
  let listBuffer: { text: string; inlines: TafsirInlineSegment[] }[] = [];

  const flushList = () => {
    if (listBuffer.length > 0) {
      blocks.push({ type: "list", items: listBuffer });
      listBuffer = [];
    }
  };

  for (let i = 0; i < items.length; i++) {
    const rawItem = items[i].trim();
    if (!rawItem) continue;

    if (isDividerLine(rawItem)) {
      flushList();
      blocks.push({ type: "divider" });
      continue;
    }

    if (isBulletLine(rawItem)) {
      const cleaned = rawItem.replace(/^(?:•|\-|\–)\s+/, "").trim();
      listBuffer.push({
        text: stripMarkersForPlainText(cleaned),
        inlines: parseInlines(cleaned, language),
      });
      continue;
    }

    flushList();

    if (isHeadingBlock(rawItem, language)) {
      const headingText = rawItem.replace(/^#{1,4}\s+/, "").trim();
      blocks.push({
        type: "heading",
        level: headingText.length <= 42 ? 3 : 4,
        text: stripMarkersForPlainText(headingText),
        inlines: parseInlines(headingText, language),
      });
      continue;
    }

    const quoteKind = isQuoteBlock(rawItem, language);
    if (quoteKind) {
      if (quoteKind === "quran" && language === "english") {
        // Pair adjacent short parenthetical translation block cleanly underneath the Arabic verse
        const nextItem = items[i + 1]?.trim();
        if (nextItem && /^\([^()]{3,280}\)[.,;:]?$/.test(nextItem)) {
          i++;
          blocks.push({
            type: "blockquote",
            kind: "quran",
            arabicVerse: rawItem,
            text: `${rawItem}\n${stripMarkersForPlainText(nextItem)}`,
            inlines: parseInlines(nextItem, language),
          });
          continue;
        }
        blocks.push({
          type: "blockquote",
          kind: "quran",
          arabicVerse: rawItem,
          text: rawItem,
          inlines: [],
        });
        continue;
      }

      blocks.push({
        type: "blockquote",
        kind: quoteKind,
        text: stripMarkersForPlainText(rawItem),
        inlines: parseInlines(rawItem, language),
      });
      continue;
    }

    blocks.push({
      type: "paragraph",
      text: stripMarkersForPlainText(rawItem),
      inlines: parseInlines(rawItem, language),
    });
  }

  flushList();
  return blocks;
}

function finalizeFormattedTafsir(
  language: TafsirLanguage,
  blocks: TafsirBlock[],
  footnotes: TafsirFootnote[],
): FormattedTafsir {
  const plainParts: string[] = [];
  for (const block of blocks) {
    if (block.type === "divider") {
      plainParts.push("* * *");
    } else if (block.type === "list") {
      plainParts.push(block.items.map((item) => `• ${item.text}`).join("\n"));
    } else {
      plainParts.push(block.text);
    }
  }
  if (footnotes.length > 0) {
    plainParts.push(footnotes.map((f) => `[${f.id}] ${f.text}`).join("\n"));
  }
  const plainText = plainParts.join("\n\n").trim();
  return {
    language,
    blocks,
    footnotes,
    plainText,
    charCount: plainText.length,
  };
}

/** Normalize both spa5k/tafsir_api JSON shapes: `Array<{...}>` and `{ ayahs: [...] }`. */
export function normalizeRawSurahPayload(raw: unknown): RawSurahAyah[] {
  const arr = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { ayahs?: unknown }).ayahs)
      ? (raw as { ayahs: unknown[] }).ayahs
      : [];

  return arr
    .filter(
      (item): item is RawSurahAyah =>
        Boolean(item) &&
        typeof item === "object" &&
        Number.isInteger((item as RawSurahAyah).ayah) &&
        typeof (item as RawSurahAyah).text === "string",
    )
    .map((item) => ({
      surah: Number.isInteger(item.surah) ? item.surah : 0,
      ayah: item.ayah,
      text: item.text,
    }))
    .sort((a, b) => a.ayah - b.ayah);
}

/** Normalize `empty_ayahs.json` into a sorted list of integer ayah numbers. */
export function normalizeEmptyAyahsPayload(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const nums = new Set<number>();
  for (const item of raw) {
    if (typeof item === "number" && Number.isInteger(item) && item > 0) {
      nums.add(item);
    } else if (item && typeof item === "object" && Number.isInteger((item as { ayah?: number }).ayah)) {
      const a = (item as { ayah: number }).ayah;
      if (a > 0) nums.add(a);
    }
  }
  return Array.from(nums).sort((a, b) => a - b);
}

/**
 * Resolve the requested ayah against surah entries and `empty_ayahs.json`, detecting
 * multi-ayah ranges (either identical consecutive commentary text or trailing empty ayahs).
 */
export function resolveSurahAyahEntry(
  ayahs: readonly RawSurahAyah[],
  emptyAyahs: readonly number[],
  requestedAyah: number,
  totalVerses: number,
): AyahRangeResolution {
  const byAyah = new Map<number, string>();
  for (const item of ayahs) {
    const trimmed = item.text.trim();
    if (trimmed) {
      byAyah.set(item.ayah, trimmed);
    }
  }
  const emptySet = new Set(emptyAyahs);

  // Locate primary ayah carrying commentary for requestedAyah
  let anchorAyah = requestedAyah;
  let anchorText = byAyah.get(requestedAyah);

  if (!anchorText || emptySet.has(requestedAyah)) {
    anchorText = undefined;
    for (let a = requestedAyah - 1; a >= 1; a--) {
      const t = byAyah.get(a);
      if (t && !emptySet.has(a)) {
        anchorAyah = a;
        anchorText = t;
        break;
      }
    }
    if (!anchorText) {
      for (let a = requestedAyah + 1; a <= totalVerses; a++) {
        const t = byAyah.get(a);
        if (t && !emptySet.has(a)) {
          anchorAyah = a;
          anchorText = t;
          break;
        }
      }
    }
  }

  if (!anchorText) {
    return {
      requestedAyah,
      range: { start: requestedAyah, end: requestedAyah },
      primaryAyah: requestedAyah,
      isCoveredByOtherAyah: false,
      rawText: "",
    };
  }

  let start = anchorAyah;
  while (start > 1) {
    const prevText = byAyah.get(start - 1);
    if (prevText === anchorText) {
      start--;
    } else {
      break;
    }
  }

  let end = anchorAyah;
  while (end < totalVerses) {
    const nextAyah = end + 1;
    const nextText = byAyah.get(nextAyah);
    if (nextText === anchorText || !nextText || emptySet.has(nextAyah)) {
      end = nextAyah;
    } else {
      break;
    }
  }

  // Edge case: if ayah 1 was empty and anchor was ayah 2, include 1..end cleanly
  if (requestedAyah < start && requestedAyah >= 1) {
    let leadingEmpty = true;
    for (let k = requestedAyah; k < start; k++) {
      if (byAyah.get(k) && !emptySet.has(k)) {
        leadingEmpty = false;
        break;
      }
    }
    if (leadingEmpty) {
      start = 1;
    }
  }

  const primaryAyah = start;
  return {
    requestedAyah,
    range: { start, end },
    primaryAyah,
    isCoveredByOtherAyah: requestedAyah !== primaryAyah && (start !== end || !byAyah.has(requestedAyah)),
    rawText: anchorText,
  };
}
