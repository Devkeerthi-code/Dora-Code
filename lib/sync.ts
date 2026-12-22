import "server-only";
import { JWT } from "google-auth-library";
import { sql } from "./db";
import { Friendly } from "./errors";
import { hashPassword } from "./passwords";
import { parseCsv, parseRegistrations, type Registration } from "./registrations";
import type { User } from "./types";

const FIELDS = ["name", "usn", "phone", "course", "semester"] as const;

/** A sheet shared as "anyone with the link can view" is read as CSV, with no Google account needed. */
async function readSharedSheet(id: string) {
  const gid = process.env.REGISTRATION_SHEET_GID ? `&gid=${encodeURIComponent(process.env.REGISTRATION_SHEET_GID)}` : "";
  const res = await fetch(`https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/export?format=csv${gid}`, { signal: AbortSignal.timeout(20_000), cache: "no-store" }).catch(() => null);
  // A private sheet answers with Google's sign-in page instead of CSV.
  if (!res?.ok || !res.headers.get("content-type")?.includes("text/csv"))
    throw new Friendly("We couldn't read the Google Sheet. In Google Sheets, press Share and set General access to “Anyone with the link: Viewer”, or upload a CSV instead.");
  return parseCsv(await res.text());
}

async function readSheet(): Promise<(string | number)[][]> {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON, id = process.env.REGISTRATION_SHEET_ID;
  if (!id) throw new Friendly("Google Sheets isn't connected yet. Set REGISTRATION_SHEET_ID, or upload a CSV instead.");
  if (!raw) return readSharedSheet(id);
  const key = JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
  const auth = new JWT({ email: key.client_email, key: key.private_key, scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"] });
  const range = encodeURIComponent(process.env.REGISTRATION_SHEET_RANGE || "Form Responses 1!A:I");
  const { data } = await auth.request<{ values?: (string | number)[][] }>({
    url: `https://sheets.googleapis.com/v4/spreadsheets/${process.env.REGISTRATION_SHEET_ID}/values/${range}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`,
    timeout: 20_000,
  });
  return data.values ?? [];
}

async function upsert(r: Registration): Promise<"added" | "updated" | "same"> {
  const [old] = await sql<User[]>`select * from users where email = ${r.email}`;
  if (!old) {
    const hash = await hashPassword(process.env.STUDENT_DEFAULT_PASSWORD!);
    const added = await sql.begin(async (tx) => {
      const [u] = await tx`insert into users ${tx({ ...r, nickname: r.name.split(" ")[0] })} on conflict (email) do nothing returning id`;
      if (u) await tx`insert into credentials(user_id, password_hash) values (${u.id}, ${hash})`;
      return !!u;
    });
    return added ? "added" : "same";
  }
  // Anything the student edited themselves stays theirs.
  const next: Record<string, unknown> = { typed_email: r.typed_email, agent_used: r.agent_used, sheet_timestamp: r.sheet_timestamp, inactive_in_sheet: false };
  for (const f of FIELDS) if (r[f] && !old.edited_fields.includes(f)) next[f] = r[f];
  if (Object.entries(next).every(([k, v]) => old[k as keyof User] === v)) return "same";
  await sql`update users set ${sql(next)} where id = ${old.id}`;
  return "updated";
}

export async function syncRegistrations(source: "sheet" | "csv", rows?: string[][]) {
  if (!process.env.STUDENT_DEFAULT_PASSWORD) throw new Friendly("STUDENT_DEFAULT_PASSWORD is not set.");
  const [busy] = await sql`select 1 from sync_runs where finished_at is null and started_at > now() - interval '2 minutes'`;
  if (busy) throw new Friendly("A sync is already running. Give it a few seconds.");
  const [run] = await sql`insert into sync_runs(source) values (${source}) returning id`;
  const done = { added: 0, updated: 0, skipped: 0 };
  try {
    const { registrations, skipped } = parseRegistrations(rows ?? await readSheet());
    done.skipped = skipped;
    if (!registrations.length) throw new Friendly("No registrations found, so nothing was changed.");
    for (let i = 0; i < registrations.length; i += 5)
      for (const what of await Promise.all(registrations.slice(i, i + 5).map(upsert))) if (what !== "same") done[what]++;
    // A CSV may be a partial export, so only the live sheet decides who has disappeared.
    if (source === "sheet") await sql`update users set inactive_in_sheet = true
      where role = 'student' and sheet_timestamp <> '' and not inactive_in_sheet and email <> all(${registrations.map((r) => r.email)})`;
    await sql`select assign_mentors()`; // new students get a mentor straight away (none happens while no mentors exist)
    await sql`update sync_runs set ${sql(done)}, finished_at = now() where id = ${run.id}`;
    return { ...done, total: registrations.length };
  } catch (e) {
    const message = e instanceof Friendly ? e.message : e instanceof Error ? e.message.slice(0, 200) : "unknown";
    await sql`update sync_runs set ${sql(done)}, finished_at = now(), error = ${message} where id = ${run.id}`;
    throw e instanceof Friendly ? e : new Friendly(`The sync stopped: ${message} You can upload a CSV instead.`);
  }
}
