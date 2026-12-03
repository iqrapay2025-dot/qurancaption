import { NextResponse } from "next/server";
import { getPayloadClient } from "@/lib/payload";

export const dynamic = "force-dynamic";

export async function GET() {
  const timestamp = new Date().toISOString();
  let dbHealthy = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Health check timeout")), 3_000);
    });

    await Promise.race([
      (async () => {
        const payload = await getPayloadClient();
        const client = await payload.db.pool.connect();
        try {
          await client.query("SELECT 1");
          dbHealthy = true;
        } finally {
          client.release();
        }
      })(),
      timeoutPromise,
    ]);
  } catch (err) {
    console.error("[health] database readiness check failed:", err instanceof Error ? err.message : err);
  } finally {
    if (timer) clearTimeout(timer);
  }

  if (!dbHealthy) {
    return NextResponse.json(
      { ok: false, db: "error", timestamp },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    { ok: true, db: "ok", timestamp },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
