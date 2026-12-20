import { getPublicVapidKey, isPushConfigured } from "@/lib/app/web-push";

export async function GET() {
  const publicKey = getPublicVapidKey();
  return Response.json(
    {
      enabled: isPushConfigured(),
      publicKey,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
