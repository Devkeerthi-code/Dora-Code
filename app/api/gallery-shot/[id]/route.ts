import { requireActor } from "@/lib/auth";
import { handler } from "@/lib/action";
import { sql } from "@/lib/db";
import { readImage } from "@/lib/files";
import { getSite } from "@/lib/site";
import type { TaskField } from "@/lib/types";
/** Submission pictures are private; this shows only a Mission 05 screenshot, and only while the gallery is open. */
export const GET = handler(async (_req, { params }: { params: Promise<{ id: string }> }) => {
  await requireActor("student");
  const id = (await params).id, none = new Response("Not found", { status: 404 });
  if (!(await getSite()).settings.gallery.open || !/^[0-9a-f-]{36}$/.test(id)) return none;
  const [s] = await sql`select s.answers, t.fields from submissions s join tasks t on t.id = s.task_id where s.id = ${id} and t.mission_number = 5 and t.status in ('live','closed')`;
  const field = (s?.fields as TaskField[] | undefined)?.find((f) => f.type === "image"), img = field && (await readImage(String(s.answers[field.id] ?? "")));
  return img ? new Response(new Uint8Array(img.bytes), { headers: { "Content-Type": img.mime, "Cache-Control": "private, max-age=600" } }) : none;
});
