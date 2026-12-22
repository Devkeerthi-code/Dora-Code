import { redirect } from "next/navigation";
import { PocketPage, SetupForm } from "@/components/entry";
import { T } from "@/components/site";
import { pageActor } from "@/lib/auth";
export const metadata = { title: "Set up your pocket" };
export default async function Setup() {
  const u = await pageActor("setup");
  if (!u.must_change_password) redirect("/");
  const { name, nickname, usn, phone, course, semester, avatar } = u;
  return <PocketPage wide title={<T k="setup.heading" />}><SetupForm initial={{ name, nickname, usn, phone, course, semester, avatar }} /></PocketPage>;
}
