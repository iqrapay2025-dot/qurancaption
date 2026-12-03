"use client";

import Attribution, { sourcesFor } from "./Attribution";
import { AlertTriangle, Download, Loader2, Minus, Plus, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { strToU8, zipSync } from "fflate";
import { appFetch, type Upgrade } from "../lib/app/client";
import { FREE_LIMITS } from "../lib/app/plans";
import { overlaySupport, renderOverlay, type OverlayStyle, type Support } from "../lib/overlay";
import {
  AUDIO_EXPORT_PRO_ONLY,
  buildAudioFilename,
  buildSeamlessAudioFilename,
  buildSingleAyahAudioFilename,
  concatenateSeamlessSamples,
  createWavBlobBuilder,
  encodeWav,
  sampleRange,
  shiftSamples,
  type AudioSamples,
} from "../lib/audioExport";
import { DEFAULT_SPLIT, fmt, toArabicDigits, buildCaptions, creditLines, toSRT, toVTT, type Verse } from "../data";
import { TRANSLITERATION_ID, type ApiVerse, type AyahFile, type Chapter, type Reciter, type TranslationRes } from "../lib/quran/types";

export type Layers = { arabic: boolean; tr1: string | null; tr2: string | null; translit: boolean; verseKey: boolean };

export type RangeSnap = { surah: number; from: number; to: number; durs?: number[] };

type Format = "srt" | "vtt";
type Mode = "combined" | "separate";
type OptionId = "srt" | "vtt" | "combined" | "separate" | "overlay" | "audio";

const EDITORS = ["CapCut", "Premiere Pro", "DaVinci Resolve", "Filmora"] as const;

const IMPORT: Record<Exclude<OptionId, "overlay">, Record<(typeof EDITORS)[number], string>> = {
  srt: {
    CapCut: "Captions → Local captions → Import, then choose the .srt file.",
    "Premiere Pro": "File → Import the .srt, then drag the caption item onto a track above your video.",
    "DaVinci Resolve": "File → Import → Subtitle…, then drag the clip onto a subtitle track.",
    Filmora: "Titles → Subtitles → Import, then choose the .srt file.",
  },
  vtt: {
    CapCut: "SRT is the safest choice here. If .vtt isn't accepted, export SRT instead.",
    "Premiere Pro": "File → Import the .vtt as a caption track. If you see an error, use SRT.",
    "DaVinci Resolve": "File → Import → Subtitle… and select the .vtt. Use SRT if your version only lists .srt.",
    Filmora: "Subtitles → Import. If the .vtt isn't accepted, export SRT instead.",
  },
  combined: {
    CapCut: "Import as one caption track. Both lines share one style, so pick an Arabic-friendly font.",
    "Premiere Pro": "Import one file. Set an Arabic-capable font for the captions in Essential Graphics → Text.",
    "DaVinci Resolve": "Import as one subtitle track and style both lines together in the Inspector.",
    Filmora: "Import one file. Both lines share one style, so choose a font that supports Arabic.",
  },
  separate: {
    CapCut: "Import the Arabic file, then the translation file, and style each track on its own.",
    "Premiere Pro": "Import both files and place them on two caption tracks to style them separately.",
    "DaVinci Resolve": "Import both, and drop each onto its own subtitle track (right-click to add a track).",
    Filmora: "Import both files. Each becomes its own subtitle track you can style separately.",
  },
  audio: {
    CapCut: "Import the WAV as an audio track and place it at 0:00 with the matching captions.",
    "Premiere Pro": "Import the WAV, add it to an audio track, and place it at 0:00 with the matching captions.",
    "DaVinci Resolve": "Import the WAV onto an audio track and align it at 0:00 with the matching captions.",
    Filmora: "Import the WAV as an audio track and place it at 0:00 with the matching captions.",
  },
};

const IMPORT_OVERLAY: Record<(typeof EDITORS)[number], string> = {
  CapCut: "Import the .webm and place it on an overlay track above your footage. WebM transparency support varies by version and platform, so test a short clip first.",
  "Premiere Pro": "Premiere's WebM support is limited and depends on the version. If it will not import, or shows a solid background, convert the file to a format with alpha (for example ProRes 4444) using a converter that keeps transparency.",
  "DaVinci Resolve": "WebM import depends on your version and operating system. If the clip will not import or comes in with a background, convert it to ProRes 4444 or a PNG sequence first.",
  Filmora: "Import the .webm and drag it to a track above your footage. Some versions ignore the alpha channel, so check the result on a test clip.",
};

const LANG_CODE: Record<string, string> = {
  english: "en", urdu: "ur", french: "fr", indonesian: "id", turkish: "tr", spanish: "es", german: "de", bengali: "bn",
  russian: "ru", malay: "ms", persian: "fa", hindi: "hi", portuguese: "pt", italian: "it", dutch: "nl", chinese: "zh",
};
const langCode = (name: string) => LANG_CODE[name.toLowerCase()] ?? (name.toLowerCase().replace(/[^a-z]/g, "").slice(0, 2) || "xx");

function Helper({ id }: { id: OptionId }) {
  return (
    <dl className="grid gap-x-3 gap-y-1.5 text-xs sm:grid-cols-[7rem_1fr]">
      {EDITORS.map((e) => (
        <div key={e} className="contents">
          <dt className="font-semibold text-foreground">{e}</dt>
          <dd className="text-muted-foreground">{id === "overlay" ? IMPORT_OVERLAY[e] : IMPORT[id][e]}</dd>
        </div>
      ))}
    </dl>
  );
}

function Option({
  id, group, checked, disabled, title, desc, badge, helpOpen, onHelp, onSelect,
}: {
  id: OptionId; group: string; checked: boolean; disabled?: boolean; title: string; desc: string; badge?: string;
  helpOpen: boolean; onHelp: () => void; onSelect: () => void;
}) {
  return (
    <div className={`rounded-sm border transition ${checked ? "border-primary bg-secondary/60 ring-1 ring-primary" : "border-border"} ${disabled ? "border-dashed opacity-70" : ""}`}>
      <label className={`flex items-start gap-3 p-3.5 ${disabled ? "cursor-not-allowed" : "cursor-pointer hover:bg-muted/60"}`}>
        <input
          type="radio" name={group} checked={checked} disabled={disabled} onChange={onSelect}
          className="mt-1 size-4 shrink-0 accent-primary"
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <b className="text-sm">{title}</b>
            {badge && <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-gold uppercase">{badge}</span>}
          </span>
          <span className="mt-0.5 block text-xs text-muted-foreground">{desc}</span>
        </span>
      </label>
      {!disabled && (
        <div className="px-3.5 pb-3 pl-10">
          <button type="button" onClick={onHelp} aria-expanded={helpOpen} className="text-xs font-semibold text-gold underline-offset-2 hover:underline">
            {helpOpen ? "Hide import steps" : "How to import"}
          </button>
          {helpOpen && <div className="mt-2.5"><Helper id={id} /></div>}
        </div>
      )}
    </div>
  );
}

async function fetchAudioBytes(url: string) {
  let parsed: URL;
  try { parsed = new URL(url); }
  catch { throw new Error("The recitation audio URL is invalid."); }
  if (parsed.protocol !== "https:") throw new Error("Recitation audio must use a secure HTTPS URL.");
  const response = await fetch(parsed, { mode: "cors", cache: "no-store" });
  if (!response.ok) throw new Error(`The recitation audio host returned HTTP ${response.status}.`);
  return response.arrayBuffer();
}

function copyAudioBuffer(buffer: AudioBuffer): AudioSamples {
  return {
    sampleRate: buffer.sampleRate,
    channels: Array.from({ length: Math.min(buffer.numberOfChannels, 2) }, (_, i) => buffer.getChannelData(i)),
  };
}

type WavFileWritable = {
  write: (data: ArrayBuffer | { type: "write"; position: number; data: ArrayBuffer }) => Promise<void>;
  close: () => Promise<void>;
  abort: (reason?: unknown) => Promise<void>;
};

type WavFileHandle = { createWritable: () => Promise<WavFileWritable> };

type SaveFilePicker = (options: {
  suggestedName: string;
  types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<WavFileHandle>;

export default function ExportDialog({ ranges, activeIndex, chapters, verses, layers, chapter, translations, reciter, isPro, requestUpgrade, onClose, onExported, style, ratio, audioMode, chapterAudioUrl, ayahFiles, audioFailed, missingAudio, ownAudio, audioSourceDuration, audioTimingReady }: { style: OverlayStyle & { tajweed?: boolean }; ratio: string; ranges: RangeSnap[]; activeIndex: number; chapters: Chapter[]; isPro: boolean; requestUpgrade: (u: Upgrade) => void; verses: Verse[]; layers: Layers; chapter: Chapter; translations: TranslationRes[]; reciter?: Reciter | null; onClose: () => void; onExported?: () => void; audioMode: "chapter" | "ayah"; chapterAudioUrl?: string; ayahFiles: AyahFile[]; audioFailed: boolean; missingAudio: boolean; ownAudio: boolean; audioSourceDuration: number; audioTimingReady: boolean }) {
  const slugOf = (id: number) => (chapters.find((c) => c.id === id)?.nameSimple ?? `surah-${id}`).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const [format, setFormat] = useState<Format>("srt");
  const [kind, setKind] = useState<"captions" | "audio" | "overlay">("captions");
  const [support, setSupport] = useState<Support | "checking" | null>(null);
  const [ov, setOv] = useState<{ phase: "idle" | "rendering" | "done" | "nocheck"; p: number; t: number; blob?: Blob; err?: string }>({ phase: "idle", p: 0, t: 0 });
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (kind !== "overlay" || support) return;
    let dead = false;
    setSupport("checking");
    overlaySupport().then((s) => { if (!dead) setSupport(s); });
    return () => { dead = true; };
  }, [kind, support]);
  const [mode, setMode] = useState<Mode>("combined");
  const [offset, setOffset] = useState(0);
  const [credit, setCredit] = useState(true);
  const [splitOn, setSplitOn] = useState(DEFAULT_SPLIT.enabled);
  const [maxAr, setMaxAr] = useState(DEFAULT_SPLIT.maxAr);
  const [maxTr, setMaxTr] = useState(DEFAULT_SPLIT.maxTr);
  const split = useMemo(() => ({ enabled: splitOn, maxAr: Math.min(500, Math.max(10, maxAr)), maxTr: Math.min(500, Math.max(10, maxTr)) }), [splitOn, maxAr, maxTr]);
  const [verseKey, setVerseKey] = useState(layers.verseKey);
  const [help, setHelp] = useState<OptionId | null>("srt");
  const multi = ranges.length > 1;
  const activeRange = ranges[activeIndex];
  const selectedAudioDuration = verses.length ? verses[verses.length - 1].end - verses[0].start + offset : 0;
  const audioUnavailable = ownAudio
    ? "You already have your own file."
    : audioFailed
      ? "The recitation audio failed to load. Try another reciter."
      : missingAudio
        ? "Audio is missing for one or more selected ayahs."
        : !reciter
          ? "Select a reciter first."
          : audioMode === "chapter"
            ? !chapterAudioUrl || !Number.isFinite(audioSourceDuration) || audioSourceDuration <= 0
              ? "The chapter audio has not loaded yet."
              : activeRange.from > 1
                ? "This chapter recording has no absolute verse timestamps, so ranges starting after ayah 1 cannot be cut reliably. Use ayah-by-ayah mode."
                : null
            : !audioTimingReady
              ? "Wait for the selected ayah audio lengths to finish measuring."
              : ayahFiles.length !== verses.length
                ? "Audio is missing for one or more selected ayahs."
                : null;
  const audioTimingError = selectedAudioDuration <= 0
      ? "The timing offset removes the entire audio range."
      : null;
  const audioUnavailableMessage = audioUnavailable ?? audioTimingError;
  const audioAvailable = !audioUnavailableMessage;
  const [perRange, setPerRange] = useState(true);
  const [asZip, setAsZip] = useState(true);
  const [audioStyle, setAudioStyle] = useState<"combined" | "seamless" | "separate">("combined");
  const [audioProgress, setAudioProgress] = useState<string | null>(null);

  const trIds = [layers.tr1, layers.tr2].filter(Boolean) as string[];
  const hasTranslation = trIds.length > 0 || layers.translit;
  const langs = [...new Set(trIds.map((id) => langCode(translations.find((t) => String(t.id) === id)?.language ?? "")))];
  const trCode = langs.length ? langs.join("-") : "translit";

  // verses for every range: the active one comes from the editor, the others are fetched and timed from their saved durations
  const fetchIds = [...new Set([layers.tr1, layers.tr2, layers.translit ? TRANSLITERATION_ID : null].filter(Boolean) as string[])].sort().join(",");
  const rangesKey = JSON.stringify(ranges.map((r, i) => (i === activeIndex ? [r.surah, r.from, r.to] : [r.surah, r.from, r.to, r.durs ?? null])));
  const [others, setOthers] = useState<Record<number, Verse[]>>({});
  const [loadErr, setLoadErr] = useState<string | null>(null);
  useEffect(() => {
    let dead = false;
    setLoadErr(null);
    Promise.all(ranges.map(async (r, i) => {
      if (i === activeIndex) return [i, null] as const;
      const res = await fetch(`/api/quran/verses?surah=${r.surah}&from=${r.from}&to=${r.to}&translations=${fetchIds}`);
      if (!res.ok) throw new Error("Couldn't load the verses for one of your ranges.");
      const j = (await res.json()) as { verses: ApiVerse[] };
      const list = j.verses.filter((v) => v.n >= r.from && v.n <= r.to);
      if (list.length !== r.to - r.from + 1) throw new Error("Couldn't load the verses for one of your ranges.");
      let acc = 0;
      return [i, list.map((v, k) => { const start = acc; acc += r.durs?.[k] ?? 5; return { ...v, start, end: acc } as Verse; })] as const;
    })).then((r) => { if (!dead) setOthers(Object.fromEntries(r.filter(([, v]) => v).map(([i, v]) => [i, v as Verse[]]))); })
      .catch((e: Error) => { if (!dead) setLoadErr(e.message); });
    return () => { dead = true; };
  }, [rangesKey, fetchIds, activeIndex]);
  const rv = useMemo(() => ranges.map((_, i) => (i === activeIndex ? verses : others[i])), [ranges, activeIndex, verses, others]);
  const loading = rv.some((v) => !v) && !loadErr;
  const untimed = ranges.some((r, i) => i !== activeIndex && !r.durs);

  const groups = useMemo(() => (multi && perRange ? ranges.map((_, i) => [i]) : [ranges.map((_, i) => i)]), [multi, perRange, ranges]);
  const files = useMemo(() => {
    const base = { ...layers, verseKey };
    const variants: { code: string; layers: Layers }[] =
      mode === "combined" || !hasTranslation || !layers.arabic
        ? [{ code: [layers.arabic ? "ar" : null, hasTranslation ? trCode : null].filter(Boolean).join("-") || "ar", layers: base }]
        : [{ code: "ar", layers: { ...base, tr1: null, tr2: null, translit: false } }, { code: trCode, layers: { ...base, arabic: false } }];
    const used = new Set<string>();
    const out: { name: string; layers: Layers; ranges: number[] }[] = [];
    for (const g of groups) {
      const label = g.map((i) => `${slugOf(ranges[i].surah)}_${ranges[i].from}-${ranges[i].to}`).join("_");
      for (const v of variants) {
        const stem = label.length + v.code.length > 70 ? `batch-${g.length}-ranges` : label;
        let name = `${stem}_${v.code}.${format}`;
        for (let n = 2; used.has(name); n++) name = `${stem}-${n}_${v.code}.${format}`;
        used.add(name);
        out.push({ name, layers: v.layers, ranges: g });
      }
    }
    return out;
  }, [layers, verseKey, mode, hasTranslation, trCode, format, groups, ranges, chapters]);

  const capsFor = (f: { layers: Layers; ranges: number[] }) => {
    let run = 0;
    const caps: ReturnType<typeof buildCaptions> = [];
    for (const i of f.ranges) {
      const vs = rv[i];
      if (!vs?.length) continue;
      caps.push(...buildCaptions(vs, f.layers, offset + run, split));
      run += vs[vs.length - 1].end - vs[0].start;
    }
    return caps;
  };
  const rendered = files.map((f) => {
    const caps = capsFor(f);
    const cr = credit ? creditLines(translations.filter((t) => t.id === f.layers.tr1 || t.id === f.layers.tr2)) : undefined;
    const body = (format === "srt" ? toSRT(caps, cr) : toVTT(caps, cr)).replace(/\r?\n/g, "\r\n");
    return { ...f, caps, body };
  });
  const captionCount = rendered.reduce((n, f) => n + f.caps.length, 0);
  const empty = !loading && rendered.every((f) => f.caps.length === 0);
  const separateUnavailable = mode === "separate" && (!hasTranslation || !layers.arabic);
  const totalVerses = ranges.reduce((n, r) => n + (r.to - r.from + 1), 0);
  const zipped = asZip && (files.length > 1 || (kind === "audio" && files.length >= 1));

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = (name: string, blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000);
  };

  const prepareAudio = async (writable?: WavFileWritable): Promise<{ files: { name: string; blob: Blob }[] }> => {
    if (!audioAvailable || !reciter) throw new Error(audioUnavailableMessage ?? "Recitation audio is unavailable.");
    if (audioMode === "chapter" && !chapterAudioUrl) throw new Error("The chapter audio has not loaded.");

    const isFullChapter = activeRange.from === 1 && activeRange.to === chapter.versesCount;
    if (audioMode === "chapter" && (isFullChapter || selectedAudioDuration > 600) && offset === 0) {
      setAudioProgress("Downloading recitation MP3…");
      const res = await fetch(chapterAudioUrl!);
      if (!res.ok) throw new Error(`The recitation host returned HTTP ${res.status}.`);
      const audioBlob = await res.blob();
      return {
        files: [{
          name: buildAudioFilename(chapter.nameSimple, activeRange.from, activeRange.to, reciter.name).replace(/\.wav$/, ".mp3"),
          blob: audioBlob,
        }],
      };
    }

    if (audioMode === "ayah" && audioStyle === "separate") {
      const byVerse = new Map(ayahFiles.map((file) => [file.verseKey, file]));
      const outFiles: { name: string; blob: Blob }[] = [];
      for (const [i, verse] of verses.entries()) {
        const file = byVerse.get(verse.key);
        if (!file) throw new Error(`Audio is missing for ayah ${verse.key}.`);
        setAudioProgress(`Downloading ayah ${i + 1} of ${verses.length}…`);
        const bytes = await fetchAudioBytes(file.audioUrl);
        outFiles.push({
          name: buildSingleAyahAudioFilename(chapter.nameSimple, verse.n, reciter.name, "mp3"),
          blob: new Blob([bytes], { type: "audio/mpeg" }),
        });
      }
      return { files: outFiles };
    }

    const context = new AudioContext();
    try {
      let output: AudioSamples | null = null;
      let audioBlob: Blob | null;
      let outName = buildAudioFilename(chapter.nameSimple, activeRange.from, activeRange.to, reciter.name);

      if (audioMode === "chapter") {
        setAudioProgress("Downloading chapter audio…");
        const decoded = await context.decodeAudioData(await fetchAudioBytes(chapterAudioUrl!));
        const start = verses[0].start;
        const end = verses[verses.length - 1].end;
        const range = sampleRange(start, end, decoded.sampleRate, decoded.length);
        if (range.end <= range.start || end > decoded.duration + 0.05) throw new Error("The selected verse timings fall outside the loaded chapter audio.");
        const channels = Array.from({ length: Math.min(decoded.numberOfChannels, 2) }, (_, i) => decoded.getChannelData(i).subarray(range.start, range.end).slice());
        output = { sampleRate: decoded.sampleRate, channels: shiftSamples(channels, decoded.sampleRate, offset) };
        const duration = output.channels[0].length / output.sampleRate;
        if (!Number.isFinite(duration) || duration <= 0) throw new Error("The selected audio range is empty.");
        setAudioProgress("Encoding WAV…");
        audioBlob = new Blob([encodeWav(output)], { type: "audio/wav" });
      } else if (audioStyle === "seamless") {
        const byVerse = new Map(ayahFiles.map((file) => [file.verseKey, file]));
        const selected = verses.map((verse) => {
          const file = byVerse.get(verse.key);
          if (!file) throw new Error(`Audio is missing for ayah ${verse.key}.`);
          return { verse, file };
        });
        const decodedChunks: AudioSamples[] = [];
        for (const [i, item] of selected.entries()) {
          setAudioProgress(`Preparing ayah ${i + 1} of ${selected.length}…`);
          const decoded = await context.decodeAudioData(await fetchAudioBytes(item.file.audioUrl));
          const ch = copyAudioBuffer(decoded);
          decodedChunks.push({
            sampleRate: ch.sampleRate,
            channels: ch.channels.map((arr) => arr.slice()),
          });
        }
        setAudioProgress("Joining ayahs seamlessly without breaks…");
        const seamless = concatenateSeamlessSamples(decodedChunks);
        const shifted: AudioSamples =
          offset !== 0
            ? { sampleRate: seamless.sampleRate, channels: shiftSamples(seamless.channels, seamless.sampleRate, offset) }
            : seamless;
        setAudioProgress("Encoding seamless WAV…");
        audioBlob = new Blob([encodeWav(shifted)], { type: "audio/wav" });
        outName = buildSeamlessAudioFilename(chapter.nameSimple, verses.map((v) => v.n), reciter.name);
      } else {
        const byVerse = new Map(ayahFiles.map((file) => [file.verseKey, file]));
        const selected = verses.map((verse) => {
          const file = byVerse.get(verse.key);
          if (!file) throw new Error(`Audio is missing for ayah ${verse.key}.`);
          return { verse, file };
        });
        const wav = createWavBlobBuilder(offset, writable ? {
          write: async (chunk) => { await writable.write(chunk); },
          finish: async (header) => {
            await writable.write({ type: "write", position: 0, data: header });
            await writable.close();
          },
        } : undefined);
        for (const [i, item] of selected.entries()) {
          setAudioProgress(`Preparing ayah ${i + 1} of ${selected.length}…`);
          const decoded = await context.decodeAudioData(await fetchAudioBytes(item.file.audioUrl));
          const duration = item.verse.end - item.verse.start;
          if (!Number.isFinite(duration) || duration <= 0) throw new Error(`The timing for ayah ${item.verse.key} is invalid.`);
          setAudioProgress(`Encoding ayah ${i + 1} of ${selected.length}…`);
          await wav.append(copyAudioBuffer(decoded));
        }
        setAudioProgress(writable ? "Finishing WAV file…" : "Assembling the WAV download in browser memory…");
        audioBlob = await wav.finish();
      }

      return {
        files: audioBlob ? [{ name: outName, blob: audioBlob }] : [],
      };
    } finally {
      await context.close();
    }
  };

  const download = async () => {
    const includesCaptions = kind === "captions" || (kind === "audio" && zipped);
    const includesAudio = kind === "audio";
    if (busy || (includesCaptions && (loading || loadErr))) return;
    if (kind === "audio" && !audioAvailable) return setError(audioUnavailableMessage);
    if (includesCaptions && !isPro && totalVerses > FREE_LIMITS.verses) { onClose(); return requestUpgrade({ code: "verse_limit" }); }
    setBusy(true);
    setError(null);
    let writable: WavFileWritable | null = null;
    try {
      const fileWindow = window as Window & { showSaveFilePicker?: SaveFilePicker };
      if (kind === "audio" && !zipped && audioMode === "ayah" && audioStyle === "combined" && fileWindow.showSaveFilePicker) {
        const handle = await fileWindow.showSaveFilePicker({
          suggestedName: buildAudioFilename(chapter.nameSimple, activeRange.from, activeRange.to, reciter?.name ?? ""),
          types: [{ description: "WAV audio", accept: { "audio/wav": [".wav"] } }],
        });
        writable = await handle.createWritable();
      }

      let out: { name: string; body: string }[] = [];
      if (includesCaptions) {
        const r = await appFetch<{ files: { name: string; body: string }[] }>("/api/app/export", {
          body: {
            ranges: ranges.map((x, i) => ({ surah: x.surah, from: x.from, to: x.to, timings: rv[i]!.map((v) => ({ n: v.n, start: v.start, end: v.end })) })),
            offset, format, split, credit,
            files: files.map((f) => ({ name: f.name, layers: f.layers, ranges: f.ranges })),
          },
        });
        if (!r.ok) {
          if (r.status === 402) { onClose(); return requestUpgrade({ code: (r.code as any) ?? "verse_limit", message: r.error }); }
          setError(r.error);
          return;
        }
        out = r.data.files.filter((f) => f.body.trim());
      }

      const audioResult = includesAudio && audioAvailable ? await prepareAudio(writable ?? undefined) : null;
      const exportedAudioFiles = audioResult?.files ?? [];
      if (writable && exportedAudioFiles.length === 0) writable = null;
      const shouldPackageZip = zipped || (kind === "audio" && exportedAudioFiles.length > 1);
      if (shouldPackageZip && (out.length > 0 || exportedAudioFiles.length > 0)) {
        const entries: Record<string, Uint8Array> = Object.fromEntries(out.map((f) => [f.name, strToU8("\uFEFF" + f.body)]));
        for (const af of exportedAudioFiles) {
          entries[af.name] = new Uint8Array(await af.blob.arrayBuffer());
        }
        const zip = zipSync(entries, { level: 6 });
        const zipStem = exportedAudioFiles.length > 0 ? (out.length > 0 ? `quran-captions-and-audio_${format}` : `quran-audio-${activeRange.from}-${activeRange.to}`) : `quran-captions_${format}`;
        save(`${zipStem}.zip`, new Blob([zip as BlobPart], { type: "application/zip" }));
      } else if (kind === "audio" && exportedAudioFiles[0]) {
        save(exportedAudioFiles[0].name, exportedAudioFiles[0].blob);
      } else {
        out.forEach((f, i) => setTimeout(() => save(f.name, new Blob(["\uFEFF" + f.body], { type: "text/plain;charset=utf-8" })), i * 350));
      }
      onExported?.();
      setTimeout(onClose, zipped ? 400 : out.length * 350 || 400);
    } catch (e) {
      const decodeFailed = e instanceof Error && (
        (e instanceof DOMException && e.name === "EncodingError") ||
        /unable to decode audio data|could not decode audio/i.test(e.message)
      );
      const message = decodeFailed
        ? "Chrome couldn't decode this full-chapter recording. In the editor, change Audio type to “Ayah by ayah” and try again. For a very long surah, you can also export a smaller verse range."
        : e instanceof RangeError
        ? "The browser ran out of memory while preparing this recording as WAV. Try ayah-by-ayah mode or another browser/device."
        : e instanceof TypeError
          ? "The browser could not read this recitation host. Check your connection or choose another reciter."
          : e instanceof Error ? e.message : "Audio export failed.";
      let cleanupMessage = "";
      if (writable) {
        try {
          await writable.abort(e);
          writable = null;
        } catch (abortError) {
          cleanupMessage = ` The incomplete file could not be removed: ${abortError instanceof Error ? abortError.message : "file cleanup failed"}.`;
        }
      }
      if (e instanceof DOMException && e.name === "AbortError") return;
      setError(message + cleanupMessage);
    } finally {
      setBusy(false);
      setAudioProgress(null);
    }
  };

  const overlayName = `${slugOf(ranges[activeIndex].surah)}_${ranges[activeIndex].from}-${ranges[activeIndex].to}_overlay.webm`;
  const overlayLen = Math.max(0.5, verses[verses.length - 1].end - verses[0].start + offset);
  const startOverlay = async () => {
    if (ov.phase === "rendering") return;
    abort.current = new AbortController();
    setOv({ phase: "rendering", p: 0, t: 0 });
    try {
      const r = await renderOverlay({
        verses, layers: { ...layers, verseKey }, style: { ...style, wordHl: style.wordHl !== false }, ratio, offset, signal: abort.current.signal,
        onProgress: (p, t) => setOv((o) => (o.phase === "rendering" ? { ...o, p, t } : o)),
      });
      if (r.alpha) {
        save(overlayName, r.blob);
        setOv({ phase: "done", p: 1, t: r.duration });
        onExported?.();
      } else {
        setOv({ phase: "nocheck", p: 1, t: r.duration, blob: r.blob });
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") setOv({ phase: "idle", p: 0, t: 0 });
      else setOv({ phase: "idle", p: 0, t: 0, err: (e as Error).message || "Rendering failed." });
    }
  };
  const nudge = (d: number) => setOffset((o) => Math.round((o + d) * 10) / 10);
  const pick = (id: OptionId, fn: () => void) => () => { fn(); setHelp(id); };
  const toggleHelp = (id: OptionId) => () => setHelp((h) => (h === id ? null : id));
  const legend = "mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase";

  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-black/50 backdrop-blur-sm sm:place-items-center" onClick={onClose}>
      <div
        role="dialog" aria-modal="true" aria-label="Export captions" onClick={(e) => e.stopPropagation()}
        className="flex max-h-[94vh] w-full flex-col overflow-hidden rounded-none border border-border bg-card shadow-2xl sm:max-w-2xl sm:rounded-md"
      >
        <div className="flex items-start justify-between border-b border-border p-5">
          <div>
            <h2 className="font-display text-xl font-bold">Export captions</h2>
            <p className="text-sm text-muted-foreground">{multi ? `${ranges.length} ranges · ${totalVerses} verses` : `${chapter.nameSimple} · ayat ${ranges[0].from}–${ranges[0].to}`} · {kind === "audio" ? "WAV" : `UTF-8 · ${format.toUpperCase()}`}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-2 hover:bg-secondary"><X size={18} /></button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          <fieldset>
            <legend className={legend}>Format</legend>
            <div className="space-y-2.5">
              <Option id="srt" group="format" checked={kind === "captions" && format === "srt"} title="SRT" badge="Recommended" desc="Works in nearly every video editor." helpOpen={help === "srt"} onHelp={toggleHelp("srt")} onSelect={pick("srt", () => { setKind("captions"); setFormat("srt"); })} />
              <Option id="vtt" group="format" checked={kind === "captions" && format === "vtt"} title="VTT" desc="WebVTT, for web players and some editors." helpOpen={help === "vtt"} onHelp={toggleHelp("vtt")} onSelect={pick("vtt", () => { setKind("captions"); setFormat("vtt"); })} />
              <Option
                id="audio" group="format" checked={kind === "audio"} disabled={!audioAvailable}
                title="Recitation audio" badge={AUDIO_EXPORT_PRO_ONLY ? "Pro" : undefined}
                desc={audioUnavailableMessage ?? "WAV for the currently open verse range, timed to match your captions."}
                helpOpen={help === "audio"} onHelp={toggleHelp("audio")}
                onSelect={() => {
                  if (AUDIO_EXPORT_PRO_ONLY && !isPro) { onClose(); return requestUpgrade({ code: "general", message: "Recitation audio export is a Pro feature." }); }
                  setKind("audio"); setHelp("audio");
                }}
              />
              <Option id="overlay" group="format" checked={kind === "overlay"} title="Transparent video overlay" badge="Pro" desc="WebM with alpha channel to drop above your footage. Captions only, no audio." helpOpen={help === "overlay"} onHelp={toggleHelp("overlay")} onSelect={() => { if (!isPro) { onClose(); return requestUpgrade({ code: "overlay_video" }); } setKind("overlay"); setHelp("overlay"); }} />
            </div>
            <p className="mt-2.5 text-xs text-muted-foreground">SRT and VTT files can&apos;t carry colors. Tajweed colors appear in the editor preview only; the transparent video does not draw them yet.</p>
          </fieldset>

          {kind === "audio" && (
            <div className="space-y-3 rounded-sm border border-border p-3.5 text-sm">
              <p>Downloads audio covering {chapter.nameSimple} {activeRange.from}–{activeRange.to}.</p>
              {audioMode === "ayah" && (
                <div className="space-y-2 border-y border-border/60 py-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Audio output style</p>
                  <label className="flex cursor-pointer items-start gap-2.5 text-xs">
                    <input type="radio" name="audio-style" checked={audioStyle === "combined"} onChange={() => setAudioStyle("combined")} className="mt-0.5 accent-primary" />
                    <span><strong className="text-foreground">All together — caption-synced (.wav)</strong><span className="block text-muted-foreground">Joins all ayahs at their full lengths so captions stay 1:1 synced.</span></span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-2.5 text-xs">
                    <input type="radio" name="audio-style" checked={audioStyle === "seamless"} onChange={() => setAudioStyle("seamless")} className="mt-0.5 accent-primary" />
                    <span><strong className="text-foreground">All together — seamless flow, no breaks (.wav)</strong><span className="block text-muted-foreground">Trims pause gaps and crossfades smoothly into one unbroken recitation.</span></span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-2.5 text-xs">
                    <input type="radio" name="audio-style" checked={audioStyle === "separate"} onChange={() => setAudioStyle("separate")} className="mt-0.5 accent-primary" />
                    <span><strong className="text-foreground">Separate file per ayah (.mp3 / .zip)</strong><span className="block text-muted-foreground">Downloads each ayah as its own separate MP3 clip.</span></span>
                  </label>
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                {audioMode === "chapter"
                  ? `The selected verse timing is cut from the full chapter recording. The timing offset (${offset >= 0 ? "+" : ""}${offset}s) is applied as ${offset >= 0 ? "leading silence" : "a trim from the start"}.`
                  : audioStyle === "separate"
                    ? "Each selected ayah downloads in original MP3 quality."
                    : audioStyle === "seamless"
                      ? `Silent gaps between ayahs are trimmed so the recitation plays continuously without breaking. The timing offset (${offset >= 0 ? "+" : ""}${offset}s) is applied at the start.`
                      : `Selected ayah files are joined in order with no gaps. The timing offset (${offset >= 0 ? "+" : ""}${offset}s) is applied as ${offset >= 0 ? "leading silence" : "a trim from the start"}.`}
              </p>
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="audio-offset" className="text-sm">Timing offset <span className="block text-xs text-muted-foreground">keeps audio aligned with the caption timing</span></label>
                <div className="flex items-center">
                  <button type="button" aria-label="Subtract 0.1 seconds" onClick={() => nudge(-0.1)} className="grid size-9 place-items-center rounded-l-sm border border-border hover:bg-muted"><Minus size={14} /></button>
                  <input id="audio-offset" type="number" step="0.1" value={offset} onChange={(e) => setOffset(Number.isFinite(e.target.valueAsNumber) ? e.target.valueAsNumber : 0)} className="h-9 w-20 border-y border-border bg-background text-center font-mono text-sm" />
                  <button type="button" aria-label="Add 0.1 seconds" onClick={() => nudge(0.1)} className="grid size-9 place-items-center rounded-r-sm border border-border hover:bg-muted"><Plus size={14} /></button>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">WAV files are uncompressed, so a full long surah takes time and storage. In Chrome, combined ayah-by-ayah exports write chunks directly to the file you choose, avoiding a large in-memory assembly.</p>
              {audioProgress && <p role="status" aria-live="polite" className="flex items-center gap-2 text-xs"><Loader2 size={14} className="animate-spin" />{audioProgress}</p>}
              <div className="rounded-sm border border-border bg-muted/40 p-3">
                <p className={legend}>Sources &amp; attribution</p>
                <Attribution translations={sourcesFor(translations, [...new Set([layers.tr1, layers.tr2, layers.translit ? TRANSLITERATION_ID : null])])} reciter={reciter} />
              </div>
            </div>
          )}

          {kind === "audio" && (
            <fieldset>
              <legend className={legend}>Bundle</legend>
              <label className={`flex items-center justify-between gap-3 rounded-sm border border-border p-3.5 text-sm ${files.length >= 1 ? "cursor-pointer" : "opacity-60"}`}>
                <span>Include captions in a .zip <span className="block text-xs text-muted-foreground">{files.length >= 1 ? `Bundles ${files.length} generated ${format.toUpperCase()} caption ${files.length === 1 ? "file" : "files"} with the downloaded audio.` : "No caption files will be created."}{!audioAvailable && ` Audio won't be included: ${audioUnavailableMessage}`}</span></span>
                <input type="checkbox" role="switch" checked={asZip} disabled={files.length < 1} onChange={(e) => setAsZip(e.target.checked)} className="size-4 shrink-0 accent-primary" />
              </label>
            </fieldset>
          )}

          {kind === "overlay" && (
            <div className="space-y-4">
              <div className="space-y-3 rounded-sm border border-border p-3.5 text-sm">
                <p className="text-xs text-muted-foreground">Draws your styled captions (Arabic, translations, font, colors, shadow, canvas size) on a transparent {ratio} canvas, in sync with your verse timing, and records a WebM with an alpha channel. The file has no audio, so keep your own recitation on its own track.</p>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label htmlFor="ovoffset" className="text-sm">Timing offset <span className="block text-xs text-muted-foreground">seconds of blank video before the first verse</span></label>
                  <div className="flex items-center">
                    <button type="button" aria-label="Subtract 0.1 seconds" onClick={() => nudge(-0.1)} className="grid size-9 place-items-center rounded-l-sm border border-border hover:bg-muted"><Minus size={14} /></button>
                    <input id="ovoffset" type="number" step="0.1" value={offset} onChange={(e) => setOffset(Number.isFinite(e.target.valueAsNumber) ? e.target.valueAsNumber : 0)} className="h-9 w-20 border-y border-border bg-background text-center font-mono text-sm" />
                    <button type="button" aria-label="Add 0.1 seconds" onClick={() => nudge(0.1)} className="grid size-9 place-items-center rounded-r-sm border border-border hover:bg-muted"><Plus size={14} /></button>
                  </div>
                </div>
                <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-border pt-3 text-sm">
                  <span>Show verse number <span translate="no" className="font-mono text-xs text-muted-foreground">﴿{toArabicDigits(verses[0].n)}﴾</span></span>
                  <input type="checkbox" role="switch" checked={verseKey} onChange={(e) => setVerseKey(e.target.checked)} className="size-4 accent-primary" />
                </label>
              </div>
              <div role="status" className="flex gap-2.5 rounded-sm border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                <span><strong>This renders in real time.</strong> This clip is about {fmt(overlayLen)} long, so it will take about {fmt(overlayLen)} to render. Keep this tab open and visible until it finishes; switching tabs pauses the drawing and leaves gaps.</span>
              </div>
              {multi && <p className="text-xs text-muted-foreground">You have {ranges.length} ranges. The overlay covers the range currently open in the editor ({slugOf(ranges[activeIndex].surah)} {ranges[activeIndex].from}–{ranges[activeIndex].to}); render the others one at a time.</p>}
              {(style.bg === "solid") && <p className="text-xs text-muted-foreground">Your solid background color is not drawn, so the video stays transparent. The semi-transparent box background is drawn.</p>}
              {style.tajweed && <p className="text-xs text-muted-foreground">Tajweed colors are not drawn into the video yet. The Arabic uses your text color.</p>}
              {style.wordHl !== false && <p className="text-xs text-muted-foreground">Word highlighting is drawn and stays an estimate based on word length, as in the preview.</p>}
              {support === "checking" && <p className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 size={13} className="animate-spin" /> Checking whether this browser can record transparency…</p>}
              {support && support !== "checking" && !support.ok && (
                <div role="alert" className="rounded-sm border border-red-500/40 bg-red-500/10 p-3.5 text-sm">
                  <strong>Transparent video is not available in this browser.</strong>
                  <p className="mt-1 text-xs">{support.message} Safari and Firefox cannot record WebM with transparency. Nothing is exported, so you will not get a file with a black background.</p>
                  <p className="mt-1 text-xs">You can still export SRT or VTT captions from this dialog.</p>
                </div>
              )}
              {support && support !== "checking" && support.ok && <p className="text-xs text-muted-foreground">This browser can record transparency. The finished file is checked for an alpha channel before it downloads.</p>}
              {ov.err && <p role="alert" className="rounded-sm border border-red-500/40 bg-red-500/10 p-3 text-xs">{ov.err}</p>}
              {ov.phase === "rendering" && (
                <div>
                  <div className="mb-1.5 flex justify-between text-xs text-muted-foreground"><span>Rendering in real time…</span><span className="font-mono">{fmt(ov.t)} / {fmt(overlayLen)} · {Math.round(ov.p * 100)}%</span></div>
                  <div role="progressbar" aria-label="Rendering progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ov.p * 100)} className="h-2.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${ov.p * 100}%` }} /></div>
                </div>
              )}
              {ov.phase === "done" && <p role="status" className="rounded-sm border border-primary/40 bg-secondary/60 p-3 text-xs"><strong>{overlayName}</strong> was saved. If it appears with a solid background in your editor, that editor does not support WebM transparency.</p>}
              {ov.phase === "nocheck" && ov.blob && (
                <div role="alert" className="rounded-sm border border-red-500/40 bg-red-500/10 p-3.5 text-xs">
                  <strong>No transparency was found in the recorded file.</strong> It would most likely have a black background, so it has not been downloaded.
                  <button type="button" onClick={() => { save(overlayName, ov.blob!); onExported?.(); }} className="mt-2 block font-semibold underline underline-offset-2">Download anyway (may have a black background)</button>
                </div>
              )}
              <p className="text-xs text-muted-foreground"><strong className="text-foreground">Support varies.</strong> Some video editors do not support WebM with alpha at all. If yours does not, use the SRT export instead, or convert the file to a format with alpha such as ProRes 4444.</p>
            </div>
          )}

          {kind === "captions" && <>
          <fieldset>
            <legend className={legend}>Files</legend>
            <div className="space-y-2.5">
              <Option id="combined" group="mode" checked={mode === "combined"} title="Combined file" desc="Arabic on the first line, translation on the second, in each caption." helpOpen={help === "combined"} onHelp={toggleHelp("combined")} onSelect={pick("combined", () => setMode("combined"))} />
              <Option id="separate" group="mode" checked={mode === "separate"} title="Separate files" desc="One Arabic file and one translation file, so each can be styled on its own." helpOpen={help === "separate"} onHelp={toggleHelp("separate")} onSelect={pick("separate", () => setMode("separate"))} />
            </div>
            {separateUnavailable && (
              <p role="status" className="mt-2 text-xs text-muted-foreground">
                Separate files need Arabic and at least one translation layer turned on. Exporting a single file instead.
              </p>
            )}
          </fieldset>

          {multi && (
            <fieldset>
              <legend className={legend}>Ranges</legend>
              <div className="space-y-3 rounded-sm border border-border p-3.5">
                <p className="text-xs text-muted-foreground">
                  {ranges.map((r, i) => `${slugOf(r.surah)} ${r.from}–${r.to}`).join(" · ")}
                </p>
                <label className="flex cursor-pointer items-center justify-between gap-3 text-sm">
                  <span>Export each range as a separate file <span className="block text-xs text-muted-foreground">Each file starts at 0:00. Turn off to join all ranges one after another in one timeline.</span></span>
                  <input type="checkbox" role="switch" checked={perRange} onChange={(e) => setPerRange(e.target.checked)} className="size-4 shrink-0 accent-primary" />
                </label>
                <label className={`flex items-center justify-between gap-3 border-t border-border pt-3 text-sm ${files.length > 1 ? "cursor-pointer" : "opacity-60"}`}>
                  <span>Download all as .zip <span className="block text-xs text-muted-foreground">{files.length > 1 ? `Bundles ${files.length} caption files${audioAvailable ? " and the current recitation audio" : `; audio unavailable: ${audioUnavailableMessage}`}.` : "Only one file will be created."}</span></span>
                  <input type="checkbox" role="switch" checked={asZip} disabled={files.length < 2} onChange={(e) => setAsZip(e.target.checked)} className="size-4 shrink-0 accent-primary" />
                </label>
                {untimed && <p role="status" className="text-xs text-amber-700 dark:text-amber-400">Some ranges haven&apos;t been timed yet, so they use 5 seconds per verse. Open each range in the editor to measure its timing first.</p>}
              </div>
            </fieldset>
          )}

          <fieldset>
            <legend className={legend}>Credit</legend>
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-sm border border-border p-3.5 text-sm">
              <span>Include translation credit <span className="block text-xs text-muted-foreground">{format === "srt" ? "Adds a final 3-second caption naming each translation source." : "Adds a NOTE comment naming each translation source. Players do not display it."}</span></span>
              <input type="checkbox" role="switch" checked={credit} onChange={(e) => setCredit(e.target.checked)} className="size-4 shrink-0 accent-primary" />
            </label>
          </fieldset>

          <fieldset>
            <legend className={legend}>Timing &amp; text</legend>
            <div className="space-y-3 rounded-sm border border-border p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label htmlFor="offset" className="text-sm">
                  Timing offset <span className="block text-xs text-muted-foreground sm:inline">seconds, use + if your audio has an intro</span>
                </label>
                <div className="flex items-center">
                  <button type="button" aria-label="Subtract 0.1 seconds" onClick={() => nudge(-0.1)} className="grid size-9 place-items-center rounded-l-sm border border-border hover:bg-muted"><Minus size={14} /></button>
                  <input
                    id="offset" type="number" step="0.1" value={offset}
                    onChange={(e) => setOffset(Number.isFinite(e.target.valueAsNumber) ? e.target.valueAsNumber : 0)}
                    className="h-9 w-20 border-y border-border bg-background text-center font-mono text-sm"
                  />
                  <button type="button" aria-label="Add 0.1 seconds" onClick={() => nudge(0.1)} className="grid size-9 place-items-center rounded-r-sm border border-border hover:bg-muted"><Plus size={14} /></button>
                </div>
              </div>
              <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-border pt-3 text-sm">
                <span>Split long verses <span className="block text-xs text-muted-foreground">Breaks at pause marks and punctuation; the verse&apos;s time is shared across the parts.</span></span>
                <input type="checkbox" role="switch" checked={splitOn} onChange={(e) => setSplitOn(e.target.checked)} className="size-4 shrink-0 accent-primary" />
              </label>
              <div className={`grid gap-3 sm:grid-cols-2 ${splitOn ? "" : "pointer-events-none opacity-50"}`}>
                {([["Arabic", maxAr, setMaxAr, "maxAr"], ["Translation", maxTr, setMaxTr, "maxTr"]] as const).map(([label, val, set, id]) => (
                  <label key={id} htmlFor={id} className="flex items-center justify-between gap-2 text-sm">
                    <span>Max characters per caption <span className="block text-xs text-muted-foreground">{label}{id === "maxAr" ? ", letters only" : ""}</span></span>
                    <input id={id} type="number" min={10} max={500} step={5} value={val} disabled={!splitOn} onChange={(e) => set(Number.isFinite(e.target.valueAsNumber) ? e.target.valueAsNumber : val)} className="h-9 w-20 rounded-sm border border-border bg-background text-center font-mono text-sm" />
                  </label>
                ))}
              </div>
              <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-border pt-3 text-sm">
                <span>Append verse key <span translate="no" className="font-mono text-xs text-muted-foreground">﴿{toArabicDigits(verses[0].n)}﴾</span></span>
                <input type="checkbox" role="switch" checked={verseKey} onChange={(e) => setVerseKey(e.target.checked)} className="size-4 accent-primary" />
              </label>
            </div>
          </fieldset>

          <div>
            <p className={legend}>Preview of output</p>
            <p role="status" aria-live="polite" className="mb-2 text-sm font-medium">This export will create {captionCount} caption{captionCount === 1 ? "" : "s"}.{rendered.length > 1 && <span className="font-normal text-muted-foreground"> ({rendered.map((f) => f.caps.length).join(" + ")} across {rendered.length} files)</span>}{loading && <span className="font-normal text-muted-foreground"> Loading ranges…</span>}</p>
            <div className="space-y-3">
              {rendered.slice(0, 4).map((f) => (
                <div key={f.name} className="overflow-hidden rounded-sm border border-border">
                  <p className="border-b border-border bg-muted px-3 py-1.5 font-mono text-xs">{f.name}</p>
                  <pre translate="no" dir="auto" className="max-h-56 overflow-auto p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
                    {f.caps.length ? f.body.replace(/\r\n/g, "\n").split("\n\n").slice(0, format === "vtt" ? 5 : 4).join("\n\n") : "No captions in this range."}
                  </pre>
                </div>
              ))}
            </div>
            {rendered.length > 4 && <p className="mt-2 font-mono text-xs text-muted-foreground">+ {rendered.length - 4} more: {rendered.slice(4).map((f) => f.name).join(", ")}</p>}
            <div className="mt-3 rounded-sm border border-border bg-muted/40 p-3">
              <p className={legend}>Sources &amp; attribution</p>
              <Attribution translations={sourcesFor(translations, [...new Set([layers.tr1, layers.tr2, layers.translit ? TRANSLITERATION_ID : null])])} reciter={reciter} />
            </div>
            {loadErr && <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">{loadErr}</p>}
            {empty && <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">This offset pushes every caption before 0:00. Increase the offset.</p>}
          </div>
          </>}
        </div>

        <div className="border-t border-border p-5">
          {error && <p role="alert" className="mb-2 text-xs text-red-600 dark:text-red-400">{error}</p>}
          {kind === "overlay" ? (
            ov.phase === "rendering" ? (
              <button onClick={() => abort.current?.abort()} className="flex w-full items-center justify-center gap-2 rounded-sm border border-border py-3 font-semibold hover:bg-muted"><X size={18} /> Cancel rendering</button>
            ) : (
              <button onClick={startOverlay} disabled={!support || support === "checking" || !support.ok || !Number.isFinite(verses[0].start)} className="flex w-full items-center justify-center gap-2 rounded-sm bg-primary py-3 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
                <Download size={18} /> {support === "checking" || !support ? "Checking browser…" : support.ok ? `Render transparent WebM (about ${fmt(overlayLen)})` : "Not available in this browser"}
              </button>
            )
          ) : (
          <button
            onClick={download}
            disabled={busy || (kind === "audio" ? !audioAvailable || (zipped && (empty || loading || !!loadErr)) : empty || loading || !!loadErr)}
            className="flex w-full items-center justify-center gap-2 rounded-sm bg-primary py-3 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
          >
            {busy ? <><Loader2 size={18} className="animate-spin" /> {audioProgress ?? "Preparing…"}</> : <><Download size={18} /> {kind === "audio" ? zipped ? `Download captions + WAV as .zip` : "Download recitation WAV" : zipped ? `Download ${rendered.length} files${audioAvailable ? " + audio" : ""} as .zip` : `${rendered.length > 1 ? `${rendered.length} ${format.toUpperCase()} files` : `${format.toUpperCase()} file`}`}</>}
          </button>
          )}
        </div>
      </div>
    </div>
  );
}
