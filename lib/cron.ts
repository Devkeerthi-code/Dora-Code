import "server-only";
import { timingSafeEqual } from "node:crypto";
import { sha } from "./auth";
/** Vercel Cron sends CRON_SECRET as a bearer token. */
export function isCron(req: Request) {
  const secret = process.env.CRON_SECRET;
  return !!secret && timingSafeEqual(Buffer.from(sha(req.headers.get("authorization") ?? "")), Buffer.from(sha(`Bearer ${secret}`)));
}
