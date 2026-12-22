import "server-only";
import { CONTENT, type Content, type ContentKey } from "./content";
import { sql } from "./db";
import { buildSettings, type Settings } from "./settings";

export type Site = { settings: Settings; content: Content };
const g = globalThis as unknown as { mpSite?: { at: number; value: Promise<Site> } };
export const forgetSite = () => { g.mpSite = undefined; };

/** Settings and wording, shared by every request on this server for up to one second. */
export function getSite(): Promise<Site> {
  if (g.mpSite && Date.now() - g.mpSite.at < 1000) return g.mpSite.value;
  const value = (async () => {
    const [settings, blocks] = await Promise.all([sql<{ key: string; value: unknown }[]>`select key, value from site_settings`, sql`select key, value from content_blocks`]);
    const content: Content = { ...CONTENT };
    for (const b of blocks) if (b.key in CONTENT) content[b.key as ContentKey] = b.value;
    return { settings: buildSettings(settings), content };
  })();
  value.catch(forgetSite);
  g.mpSite = { at: Date.now(), value };
  return value;
}
/** Always fresh. For decisions such as "are certificates released?". */
export function freshSettings() { forgetSite(); return getSite().then((s) => s.settings); }
