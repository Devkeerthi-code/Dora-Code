import { z } from "zod";
import { audit, handler, parse } from "@/lib/action";
import { rateLimit, requireActor } from "@/lib/auth";
import { Friendly } from "@/lib/errors";
import { MAX_IMAGE, saveImage } from "@/lib/files";

export const POST = handler(async (req) => {
  const kind = parse(z.enum(["submission", "avatar", "asset"]), new URL(req.url).searchParams.get("kind"));
  const actor = await requireActor(kind === "asset" ? "operator" : kind === "avatar" ? "setup" : "student");
  await rateLimit(`upload:${actor.id}`, 10, 60, "That's a lot of pictures! Wait a minute, then try again.");
  if (Number(req.headers.get("content-length") ?? 0) > MAX_IMAGE + 10_000) throw new Friendly("That picture is too big. Use one smaller than 5 MB.", 413);
  const file = (await req.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) throw new Friendly("Choose a picture first.");
  const ref = await saveImage(actor.id, kind, file.name, Buffer.from(await file.arrayBuffer()));
  if (kind === "asset") await audit(actor, "asset uploaded", ref, null, { name: file.name.slice(0, 120) });
  return Response.json({ ref });
});
