import "server-only";
import { headers } from "next/headers";
/** SITE_URL wins, so links in emails, QR codes and share pages can't be changed by a forged Host header. */
export async function baseUrl() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return `http://${(await headers()).get("host") ?? "localhost:3000"}`;
}
