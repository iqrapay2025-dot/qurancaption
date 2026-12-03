import { csrf, ok } from "@/lib/app/http";
import { clearSession, currentUser, readSessionTokenMeta } from "@/lib/app/session";
import { getPayloadClient } from "@/lib/payload";

export async function POST(req: Request) {
  const bad = csrf(req); if (bad) return bad;

  // Revoke the active session server-side from users.sessions before clearing cookie.
  try {
    const [user, meta] = await Promise.all([
      currentUser().catch(() => null),
      readSessionTokenMeta().catch(() => null),
    ]);
    if (user && meta?.sid) {
      const existingSessions = Array.isArray((user as { sessions?: unknown }).sessions)
        ? ((user as { sessions?: Array<{ id?: string }> }).sessions ?? [])
        : [];
      const remaining = existingSessions.filter((s) => s?.id !== meta.sid);
      if (remaining.length !== existingSessions.length) {
        const payload = await getPayloadClient();
        await payload.update({
          collection: "users",
          id: user.id,
          data: { sessions: remaining } as never,
          overrideAccess: true,
          depth: 0,
        });
      }
    }
  } catch {
    // Still clear cookie if DB session cleanup fails transiently.
  }

  await clearSession();
  return ok();
}
