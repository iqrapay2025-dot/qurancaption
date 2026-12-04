import { describe, expect, it } from "vitest";
import {
  detectSegmentLanguage,
  estimateSpokenDurationSeconds,
  extractSpokenSegmentsFromLexical,
  formatSpokenDuration,
  pickBestSpeechVoice,
  splitTextForSpeech,
} from "./speech";

describe("blog speech synthesis helpers", () => {
  it("detects Arabic vs English text segments cleanly", () => {
    expect(detectSegmentLanguage("Read Surah Al-Kahf every Friday morning.")).toBe("en-US");
    expect(detectSegmentLanguage("سُبْحَانَ اللَّهِ وَبِحَمْدِهِ سُبْحَانَ اللَّهِ الْعَظِيمِ")).toBe("ar-SA");
  });

  it("splits long paragraphs into <= maxChars chunks without losing words", () => {
    const longParagraph = [
      "First sentence talks about consistency in daily recitation.",
      "Second sentence explains how even ten focused minutes builds lifelong connection with the Quran.",
      "Third sentence reminds readers to pause for reflection and apply each verse calmly throughout the day.",
      "Fourth sentence encourages gentle review before sleeping each night.",
    ].join(" ");

    const chunks = splitTextForSpeech(longParagraph, 140);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) {
      expect(c.length).toBeLessThanOrEqual(140);
    }
    expect(chunks.join(" ")).toBe(longParagraph);
  });

  it("extracts title, non-duplicate excerpt, and Lexical blocks in reading order", () => {
    const lexical = {
      root: {
        type: "root",
        children: [
          {
            type: "heading",
            children: [{ type: "text", text: "1. Start Before Fajr" }],
          },
          {
            type: "paragraph",
            children: [
              { type: "text", text: "Keep your mushaf open beside you." },
            ],
          },
          {
            type: "quote",
            children: [{ type: "text", text: "رَبِّ زِدْنِي عِلْمًا" }],
          },
          {
            type: "list",
            children: [
              { type: "listitem", children: [{ type: "text", text: "Review Sabqi daily" }] },
            ],
          },
        ],
      },
    };

    const segments = extractSpokenSegmentsFromLexical(
      "Calm Morning Hifz",
      "A gentle 15-minute routine to retain more.",
      lexical
    );

    expect(segments.map((s) => s.kind)).toEqual([
      "title",
      "paragraph",
      "heading",
      "paragraph",
      "quote",
      "list",
    ]);
    expect(segments[0].text).toBe("Calm Morning Hifz");
    expect(segments[1].text).toBe("A gentle 15-minute routine to retain more.");
    expect(segments[4].lang).toBe("ar-SA");
    expect(segments[5].text).toBe("Review Sabqi daily");

    // Deduplicates excerpt when body begins with the exact same sentence
    const deduped = extractSpokenSegmentsFromLexical(
      "Calm Morning Hifz",
      "1. Start Before Fajr",
      lexical
    );
    expect(deduped).toHaveLength(5);
  });

  it("estimates and formats spoken duration cleanly", () => {
    const segments = [
      { id: "1", text: Array.from({ length: 155 }, () => "word").join(" "), lang: "en-US" as const, kind: "paragraph" as const },
    ];
    expect(estimateSpokenDurationSeconds(segments, 1)).toBe(60);
    expect(estimateSpokenDurationSeconds(segments, 1.5)).toBe(40);
    expect(formatSpokenDuration(65)).toBe("1:05");
    expect(formatSpokenDuration(0)).toBe("0:00");
  });

  it("picks preferred or highest-quality voice for segment language", () => {
    const voices = [
      { name: "Alex", lang: "en-US", voiceURI: "en-alex", localService: true },
      { name: "Google US English Natural", lang: "en-US", voiceURI: "en-google", localService: false },
      { name: "Majed", lang: "ar-SA", voiceURI: "ar-majed", localService: true },
    ] as SpeechSynthesisVoice[];

    expect(pickBestSpeechVoice(voices, "en-US")?.voiceURI).toBe("en-google");
    expect(pickBestSpeechVoice(voices, "en-US", "en-alex")?.voiceURI).toBe("en-alex");
    // Preferred English voice is ignored when speaking Arabic segment
    expect(pickBestSpeechVoice(voices, "ar-SA", "en-alex")?.voiceURI).toBe("ar-majed");
  });
});
