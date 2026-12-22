export type Registration = {
  email: string; name: string; typed_email: string; usn: string; phone: string; course: string; semester: string; agent_used: string; sheet_timestamp: string;
};
type Cell = string | number | boolean | null | undefined;

const text = (c: Cell) => String(c ?? "").replace(/\s+/g, " ").trim();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Google Forms writes D/M/Y or M/D/Y depending on the sheet's locale, so the whole column decides. */
function timestampReader(rows: Cell[][]) {
  const dates = rows.map((r) => /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(text(r[0]))).filter((m) => m !== null);
  const monthFirst = dates.some((m) => +m[2] > 12) && !dates.some((m) => +m[1] > 12);
  return (c: Cell): number => {
    if (typeof c === "number") return c * 86400_000; // Sheets serial date
    const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})[ ,]*(\d{1,2})?:?(\d{1,2})?:?(\d{1,2})?\s*([ap]m)?/i.exec(text(c));
    if (!m) return Date.parse(text(c)) || 0;
    const [day, month] = monthFirst ? [+m[2], +m[1]] : [+m[1], +m[2]];
    let hour = +(m[4] ?? 0);
    if (m[7]) hour = (hour % 12) + (m[7].toLowerCase() === "pm" ? 12 : 0);
    return Date.UTC(+m[3], month - 1, day, hour, +(m[5] ?? 0), +(m[6] ?? 0));
  };
}

/** Sheet rows (header first) → one clean registration per email. The newest timestamp wins; on a tie, the later row. */
export function parseRegistrations(all: Cell[][]): { registrations: Registration[]; skipped: number; duplicates: number } {
  const header = (all[0] ?? []).map((c) => text(c).toLowerCase());
  if (!header[0]?.startsWith("timestamp") || !header[1]?.startsWith("email address"))
    throw new Error("The columns don't look like the registration form. The first two must be Timestamp and Email Address.");
  const rows = all.slice(1).filter((r) => r.some((c) => text(c)));
  const time = timestampReader(rows);
  const newest = new Map<string, { at: number; reg: Registration }>();
  let skipped = 0, duplicates = 0;
  for (const r of rows) {
    const email = text(r[1]).toLowerCase();
    if (!EMAIL.test(email)) { skipped++; continue; }
    const at = time(r[0]);
    const seen = newest.get(email);
    if (seen) duplicates++;
    if (seen && seen.at > at) continue;
    newest.set(email, { at, reg: {
      email, name: text(r[2]), typed_email: text(r[3]), usn: text(r[4]).toUpperCase(), phone: text(r[5]),
      course: text(r[6]), semester: text(r[7]), agent_used: text(r[8]), sheet_timestamp: text(r[0]),
    } });
  }
  return { registrations: [...newest.values()].map((x) => x.reg), skipped, duplicates };
}

/** RFC 4180 CSV: quoted cells, doubled quotes and line breaks inside quotes. */
export function parseCsv(input: string): string[][] {
  const rows: string[][] = [[]];
  let cell = "", quoted = false;
  const s = input.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ",") { rows.at(-1)!.push(cell); cell = ""; }
    else if (c === "\n") { rows.at(-1)!.push(cell); cell = ""; rows.push([]); }
    else if (c !== "\r") cell += c;
  }
  rows.at(-1)!.push(cell);
  return rows.filter((r) => r.some((x) => x !== ""));
}
/** Leading = + - @ would run as a formula in Excel, so those cells are prefixed with a quote mark. */
export const toCsv = (rows: unknown[][]) => "\uFEFF" + rows.map((r) => r.map((v) => {
  let s = v instanceof Date ? v.toISOString() : String(v ?? "");
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}).join(",")).join("\r\n");
