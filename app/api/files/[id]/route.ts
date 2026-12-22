import { getActor, allowed } from "@/lib/auth";
import { sql } from "@/lib/db";
import { readImage } from "@/lib/files";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const f = await readImage(`file:${(await params).id}`);
  if (!f) return new Response("Not found", { status: 404 });
  const isPublic = f.kind !== "submission";
  if (!isPublic) {
    const u = await getActor();
    // A mentor may see pictures from their own students only.
    const mentorOf = u?.role === "mentor" && (await sql`select 1 from users where id = ${f.owner_id} and mentor_id = ${u.id}`).length > 0;
    if (!u || (u.id !== f.owner_id && !mentorOf && !allowed(u, "operator"))) return new Response("Not found", { status: 404 });
  }
  return new Response(new Uint8Array(f.bytes), { headers: {
    "Content-Type": f.mime, "Content-Security-Policy": "default-src 'none'",
    "Cache-Control": isPublic ? "public, max-age=31536000, s-maxage=31536000, immutable" : "private, max-age=3600",
  } });
}
