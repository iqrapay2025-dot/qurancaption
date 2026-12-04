import { NextResponse } from "next/server";
import { getPayloadClient } from "@/lib/payload";

export const runtime = "nodejs";
export const revalidate = 60;

export async function GET() {
  try {
    const payload = await getPayloadClient();
    const [usersRes, subscribersRes] = await Promise.all([
      payload.find({
        collection: "users",
        overrideAccess: true,
        depth: 0,
        pagination: false,
        limit: 20000,
        select: { email: true },
      }),
      payload
        .find({
          collection: "newsletter-subscribers",
          where: { status: { equals: "active" } },
          overrideAccess: true,
          depth: 0,
          pagination: false,
          limit: 20000,
          select: { email: true },
        })
        .catch(() => ({ docs: [] })),
    ]);

    const uniqueEmails = new Set<string>();
    let usersWithoutEmail = 0;

    for (const user of usersRes.docs ?? []) {
      const email = typeof user.email === "string" ? user.email.trim().toLowerCase() : "";
      if (email) {
        uniqueEmails.add(email);
      } else {
        usersWithoutEmail += 1;
      }
    }

    for (const subscriber of subscribersRes.docs ?? []) {
      const email = typeof subscriber.email === "string" ? subscriber.email.trim().toLowerCase() : "";
      if (email) {
        uniqueEmails.add(email);
      }
    }

    const totalSignups = uniqueEmails.size + usersWithoutEmail;

    return NextResponse.json(
      { totalSignups },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=300",
        },
      },
    );
  } catch (err) {
    console.error("[api/stats/public] failed to count users:", err);
    return NextResponse.json(
      { totalSignups: null },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }
}
