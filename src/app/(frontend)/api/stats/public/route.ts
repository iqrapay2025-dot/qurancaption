import { NextResponse } from "next/server";
import { getPayloadClient } from "@/lib/payload";

export const runtime = "nodejs";
export const revalidate = 300;

export async function GET() {
  let totalSignups = 0;

  try {
    const payload = await getPayloadClient();
    const res = await payload.count({ collection: "users" });
    totalSignups = typeof res.totalDocs === "number" ? res.totalDocs : 0;
  } catch {
    totalSignups = 0;
  }

  return NextResponse.json(
    { totalSignups },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=300, s-maxage=300, stale-while-revalidate=600",
      },
    },
  );
}
