import { NextRequest, NextResponse } from "next/server";
import { csrf } from "@/lib/app/http";
import { currentUser } from "@/lib/app/session";
import { rateLimit } from "@/lib/app/rate-limit";

export const dynamic = "force-dynamic";

const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_AUDIO_MIME_CONTENT_TYPE: Record<string, string> = {
  "audio/webm": "audio/webm",
  "audio/ogg": "audio/ogg",
  "audio/mpeg": "audio/mpeg",
  "audio/mp3": "audio/mpeg",
  "audio/mp4": "audio/mp4",
  "audio/x-m4a": "audio/mp4",
  "audio/m4a": "audio/mp4",
  "audio/wav": "audio/wav",
  "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wav",
};

function hasValidAudioMagicBytes(buf: Buffer): boolean {
  if (buf.length < 12) return false;
  // RIFF....WAVE
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WAVE") {
    return true;
  }
  // OggS
  if (buf.subarray(0, 4).toString("ascii") === "OggS") return true;
  // WebM / Matroska EBML header (0x1A 0x45 0xDF 0xA3)
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return true;
  // MP4 / M4A ftyp box at offset 4
  if (buf.subarray(4, 8).toString("ascii") === "ftyp") return true;
  // MP3 ID3v2 header or MPEG frame sync (0xFF 0xE0+)
  if (buf.subarray(0, 3).toString("ascii") === "ID3") return true;
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return true;
  // FLAC
  if (buf.subarray(0, 4).toString("ascii") === "fLaC") return true;
  return false;
}

/**
 * Cloud Quran Whisper Speech Transcription Endpoint
 * Connects to the Tarteel Quran Whisper model (tarteel-ai/whisper-base-ar-quran)
 * via Hugging Face Serverless Inference, or OpenAI Whisper fallback.
 */
export async function POST(req: NextRequest) {
  try {
    const badCsrf = csrf(req);
    if (badCsrf) return badCsrf;

    const contentLength = Number(req.headers.get("content-length") || "0");
    if (Number.isFinite(contentLength) && contentLength > MAX_AUDIO_BYTES + 1024 * 1024) {
      return NextResponse.json(
        { error: "FILE_TOO_LARGE", message: "Audio file exceeds the 10 MB limit." },
        { status: 413 },
      );
    }

    const user = await currentUser().catch(() => null);
    if (!user) {
      return NextResponse.json(
        { error: "UNAUTHORIZED", message: "Sign in to use voice transcription." },
        { status: 401 },
      );
    }
    if (!user.emailVerified) {
      return NextResponse.json(
        { error: "EMAIL_UNVERIFIED", message: "Please verify your email address before using voice transcription." },
        { status: 403 },
      );
    }

    const rl = await rateLimit(`quran:transcribe:${String(user.id)}`, 10, 60 * 1000, { failClosed: true });
    if (!rl.ok) {
      return NextResponse.json(
        {
          error: "RATE_LIMITED",
          message: "Too many transcription requests. Please wait and try again.",
          retryAfter: rl.retryAfter,
        },
        { status: 429, headers: { "Retry-After": String(rl.retryAfter) } },
      );
    }

    const formData = await req.formData();
    const rawFile = formData.get("audio");

    if (!(rawFile instanceof Blob) || rawFile.size === 0) {
      return NextResponse.json(
        { error: "NO_AUDIO", message: "No audio file provided in request." },
        { status: 400 },
      );
    }

    if (rawFile.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: "FILE_TOO_LARGE", message: "Audio file exceeds the 10 MB limit." },
        { status: 413 },
      );
    }

    const baseMime = (rawFile.type || "").split(";")[0].trim().toLowerCase();
    const safeMime = ALLOWED_AUDIO_MIME_CONTENT_TYPE[baseMime];
    if (baseMime && !safeMime) {
      return NextResponse.json(
        { error: "UNSUPPORTED_AUDIO_TYPE", message: "Upload a valid mp3, m4a, ogg, wav, or webm audio file." },
        { status: 400 },
      );
    }

    const hfToken = process.env.HF_TOKEN || process.env.HUGGINGFACE_API_KEY;
    const openaiKey = process.env.OPENAI_API_KEY;
    if (!hfToken && !openaiKey) {
      return NextResponse.json(
        {
          error: "SERVICE_UNAVAILABLE",
          message: "Cloud speech transcription is currently unavailable.",
        },
        { status: 503 },
      );
    }

    const arrayBuffer = await rawFile.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    if (!hasValidAudioMagicBytes(buffer)) {
      return NextResponse.json(
        { error: "INVALID_AUDIO_CONTENT", message: "The uploaded file does not appear to be valid audio." },
        { status: 400 },
      );
    }

    // 1. Primary: Tarteel's Hugging Face Whisper Model
    if (hfToken) {
      try {
        const hfResponse = await fetch(
          "https://router.huggingface.co/hf-inference/models/tarteel-ai/whisper-base-ar-quran",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${hfToken}`,
              "Content-Type": safeMime ?? "audio/webm",
            },
            body: buffer,
            signal: AbortSignal.timeout(10_000),
          },
        );

        if (hfResponse.ok) {
          const data = await hfResponse.json();
          if (data.text) {
            return NextResponse.json({
              provider: "tarteel-whisper",
              text: data.text || "",
            });
          }
        } else {
          console.warn("Hugging Face Tarteel inference status:", hfResponse.status);
        }
      } catch (networkErr: unknown) {
        console.warn("Hugging Face network timeout or error:", networkErr instanceof Error ? networkErr.name : "error");
      }

      if (openaiKey) {
        try {
          const openAiFormData = new FormData();
          openAiFormData.append("file", rawFile, "recitation.webm");
          openAiFormData.append("model", "whisper-1");
          openAiFormData.append("language", "ar");

          const openAiResponse = await fetch("https://api.openai.com/v1/audio/transcriptions", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${openaiKey}`,
            },
            body: openAiFormData,
            signal: AbortSignal.timeout(30_000),
          });

          if (openAiResponse.ok) {
            const data = await openAiResponse.json();
            return NextResponse.json({
              provider: "openai-whisper",
              text: data.text || "",
            });
          }
        } catch (openAiErr: unknown) {
          console.warn("OpenAI fallback error:", openAiErr instanceof Error ? openAiErr.name : "error");
        }
      }

      return NextResponse.json({
        provider: "browser-engine",
        text: "",
        fallback: true,
        message: "Cloud speech engine is temporarily unavailable. Using client speech engine.",
      });
    }

    // 2. Secondary: OpenAI Whisper Fallback
    if (openaiKey) {
      const openAiFormData = new FormData();
      openAiFormData.append("file", rawFile, "recitation.webm");
      openAiFormData.append("model", "whisper-1");
      openAiFormData.append("language", "ar");

      const openAiResponse = await fetch("https://api.openai.com/v1/audio/transcriptions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openaiKey}`,
        },
        body: openAiFormData,
        signal: AbortSignal.timeout(30_000),
      });

      if (openAiResponse.ok) {
        const data = await openAiResponse.json();
        return NextResponse.json({
          provider: "openai-whisper",
          text: data.text || "",
        });
      }
    }

    // 3. Neither key is configured (generic message, no env var names leaked)
    return NextResponse.json(
      {
        error: "SERVICE_UNAVAILABLE",
        message: "Cloud speech transcription is currently unavailable.",
      },
      { status: 503 },
    );
  } catch (err: unknown) {
    console.error("Transcribe API error:", err instanceof Error ? err.name : "error");
    return NextResponse.json(
      { error: "SERVER_ERROR", message: "Internal server error" },
      { status: 500 },
    );
  }
}
