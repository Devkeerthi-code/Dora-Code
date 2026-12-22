import { AssetsLibrary } from "@/components/master";
import { pageActor } from "@/lib/auth";
import type { ContentKey } from "@/lib/content";
import { sql } from "@/lib/db";
import { getSite } from "@/lib/site";
const SLOTS: [ContentKey, string][] = [["img.helper_avatar", "Ask Doraemon picture"], ["img.bell", "Bell (rings when tapped)"], ["img.logo_doracode", "Dora-Code logo"], ["img.logo_accelerate", "Accelerate RVCE logo"], ["img.hero", "Home page picture"]];
export default async function Page() {
  await pageActor("master");
  const [{ content }, assets] = await Promise.all([getSite(), sql<{ id: string; name: string }[]>`select id, name from files where kind = 'asset' order by created_at desc limit 300`]);
  return <><h1 className="text-2xl">Images</h1><AssetsLibrary slots={SLOTS.map(([key, label]) => ({ key, label, value: content[key] }))} assets={[...assets]} /></>;
}
