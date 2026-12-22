import { PocketPage, ResetForm } from "@/components/entry";
import { T } from "@/components/site";
export const metadata = { title: "New password", referrer: "no-referrer" };
export default async function Reset({ searchParams }: { searchParams: Promise<{ token?: string }> }) { return <PocketPage title={<T k="reset.heading" />}><ResetForm token={(await searchParams).token ?? ""} /></PocketPage>; }
