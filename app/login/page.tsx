import { redirect } from "next/navigation";
import { Intro } from "@/components/anim/intro";
import { LoginForm, PocketPage } from "@/components/entry";
import { SpeechList } from "@/components/dashboard";
import { Sections } from "@/components/sections";
import { T } from "@/components/site";
import { getActor } from "@/lib/auth";
import { getSite } from "@/lib/site";
import { getEventState } from "@/lib/state";

export const metadata = { title: "Log in" };
export default async function Login({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  const u = await getActor();
  if (u && !(u.role === "master" && (await searchParams).preview)) redirect("/");
  const { settings } = await getSite();
  const news = settings.sections.login.some((s) => s.visible && s.type === "announcement") ? (await getEventState()).announcements : [];
  return <><Intro /><PocketPage title={<T k="login.heading" />} hero={{ images: settings.theme.hero_images }}><LoginForm /></PocketPage><div className="mx-auto grid max-w-lg gap-4 px-3 pb-10"><Sections list={settings.sections.login} parts={{
    hero: <p className="text-center text-lg"><T k="login.welcome" /></p>,
    announcement: news.length ? <SpeechList items={news} /> : null,
  }} /></div></>;
}
