import { ADHAN_MUEZZINS, getAdhanAudioUrl, getAdhanMuezzin } from "@/lib/prayer-times/adhan";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const muezzinId = url.searchParams.get("muezzin");
  const prayer = url.searchParams.get("prayer");
  const selected = getAdhanMuezzin(muezzinId);
  const audioUrl = getAdhanAudioUrl(muezzinId, prayer);

  return Response.json(
    {
      muezzins: ADHAN_MUEZZINS,
      selected: {
        id: selected.id,
        name: selected.name,
        location: selected.location,
        audioUrl,
      },
      islamicloudConfigured: Boolean(process.env.ISLAMICLOUD_API_KEY?.trim()),
    },
    {
      headers: {
        "Cache-Control": "public, max-age=3600",
      },
    }
  );
}
