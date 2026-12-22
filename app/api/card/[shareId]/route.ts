import { getActor } from "@/lib/auth";
import { sql } from "@/lib/db";
import { cardByShareId } from "@/lib/finale-data";
import { cardImage } from "@/lib/images";

export async function GET(req: Request, { params }: { params: Promise<{ shareId: string }> }) {
  const q = new URL(req.url).searchParams, d = await cardByShareId((await params).shareId);
  if (!d) return new Response("Not found", { status: 404 });
  const png = await cardImage(d, q.get("size") === "wide"), headers = new Headers(png.headers);
  headers.set("Cache-Control", "public, max-age=0, s-maxage=30");
  if (q.has("download")) {
    if ((await getActor())?.id === d.userId) await sql`update result_cards set downloaded_at = coalesce(downloaded_at, now()) where user_id = ${d.userId}`;
    headers.set("Cache-Control", "private, no-store");
    headers.set("Content-Disposition", 'attachment; filename="dora-code-card.png"');
  }
  return new Response(png.body, { headers });
}
