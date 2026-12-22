"use server";
import { z } from "zod";
import { action, audit } from "@/lib/action";
import { CONTENT, type ContentKey } from "@/lib/content";
import { sql } from "@/lib/db";
import { Friendly } from "@/lib/errors";
import { publish } from "@/lib/realtime";
import { forgetSite } from "@/lib/site";

export const saveContent = action("master", z.object({ key: z.string(), value: z.string().trim().max(2000, "Keep it under 2,000 letters.") }), async ({ key, value }, actor) => {
  if (!(key in CONTENT)) throw new Friendly("That text can't be edited.");
  if (key.startsWith("img.") && value && !/^file:[0-9a-f-]{36}$/.test(value)) throw new Friendly("Upload a picture first.");
  const [old] = await sql`select value from content_blocks where key = ${key}`;
  if (!value || value === CONTENT[key as ContentKey]) await sql`delete from content_blocks where key = ${key}`;
  else await sql`insert into content_blocks(key, value) values (${key}, ${value}) on conflict (key) do update set value = excluded.value, updated_at = now()`;
  await audit(actor, "wording changed", key, old?.value ?? CONTENT[key as ContentKey], value || "(original)");
  forgetSite();
  await publish("all", "site");
});
