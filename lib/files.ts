import "server-only";
import { sql } from "./db";
import { Friendly } from "./errors";

export const MAX_IMAGE = 5 * 1024 * 1024;
export function sniff(b: Buffer): string | null {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}
export async function saveImage(ownerId: string, kind: "submission" | "avatar" | "asset", name: string, bytes: Buffer) {
  if (bytes.length > MAX_IMAGE) throw new Friendly("That picture is too big. Use one smaller than 5 MB.", 413);
  const mime = sniff(bytes);
  if (!mime) throw new Friendly("That file isn't a picture we can read. Use a PNG, JPG or WebP image.");
  // shortcut: images live in Postgres, about 200 KB each after browser compression; move to object storage past ~1,000 students.
  const [f] = await sql`insert into files(owner_id, kind, name, mime, bytes) values (${ownerId}, ${kind}, ${name.slice(0, 120)}, ${mime}, ${bytes}) returning id`;
  return `file:${f.id}`;
}
export async function readImage(ref: string) {
  const id = /^file:([0-9a-f-]{36})$/.exec(ref)?.[1];
  if (!id) return null;
  const [f] = await sql<{ mime: string; bytes: Buffer; owner_id: string; kind: string }[]>`select mime, bytes, owner_id, kind from files where id = ${id}`;
  return f ?? null;
}
export async function ownsImage(userId: string, ref: string, kind: string) {
  const id = /^file:([0-9a-f-]{36})$/.exec(ref)?.[1];
  return !!id && (await sql`select 1 from files where id = ${id} and owner_id = ${userId} and kind = ${kind}`).length > 0;
}
