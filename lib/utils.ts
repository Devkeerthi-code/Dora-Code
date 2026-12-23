import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export const cn = (...c: ClassValue[]) => twMerge(clsx(c));
export const imageUrl = (ref: string) => (ref.startsWith("file:") ? `/api/files/${ref.slice(5)}` : ref);
export const when = (d: Date | string) => new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const timeOf = (d: Date | string) => new Date(d).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
/** Who "says" an announcement: the same character every time for the same announcement. */
export function speakerFor(id: number | string, speakers: string[]) {
  const n = [...String(id)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  return speakers.length ? speakers[n % speakers.length] : "";
}
