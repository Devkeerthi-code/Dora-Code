import { PDFDocument } from "pdf-lib";
import { getActor, isOperator } from "@/lib/auth";
import { sql } from "@/lib/db";
import { certById } from "@/lib/finale-data";
import { certificateImage } from "@/lib/images";
import { baseUrl } from "@/lib/url";

/** The full certificate shows the USN, so only its owner (and operators) can open it. The public page is /verify. */
export async function GET(req: Request, { params }: { params: Promise<{ certId: string }> }) {
  const q = new URL(req.url).searchParams, [d, u] = [await certById((await params).certId), await getActor()];
  if (!d || !u || (u.id !== d.userId && !isOperator(u))) return new Response("Not found", { status: 404 });
  const png = await (await certificateImage(d, `${await baseUrl()}/verify/${d.certId}`)).arrayBuffer();
  if (q.has("download") && u.id === d.userId) await sql`update certificates set downloaded_at = coalesce(downloaded_at, now()) where user_id = ${u.id}`;
  const pdf = q.get("format") === "pdf";
  let body: ArrayBuffer | Uint8Array = png;
  if (pdf) {
    const doc = await PDFDocument.create(), page = doc.addPage([841.89, 595.28]);
    doc.setTitle(`${d.settings.event_title}: ${d.name}`);
    page.drawImage(await doc.embedPng(png), { x: 0, y: 0, width: 841.89, height: 595.28 });
    body = await doc.save();
  }
  return new Response(new Uint8Array(body), { headers: { "Content-Type": pdf ? "application/pdf" : "image/png", "Cache-Control": "private, no-store",
    "Content-Disposition": `${q.has("download") ? "attachment" : "inline"}; filename="dora-code-certificate.${pdf ? "pdf" : "png"}"` } });
}
