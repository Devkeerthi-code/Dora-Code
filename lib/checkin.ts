import "server-only";
import { createHmac } from "node:crypto";
/** A new 4-digit code every minute. The previous one still works, for slow typers. */
export function checkinCodes(now = Date.now()) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return [];
  return [0, 1].map((back) => String(createHmac("sha256", secret).update(`checkin:${Math.floor(now / 60_000) - back}`).digest().readUInt32BE(0) % 10_000).padStart(4, "0"));
}
