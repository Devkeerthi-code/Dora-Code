import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { cardByShareId } from "@/lib/finale-data";
import { baseUrl } from "@/lib/url";

type P = { params: Promise<{ shareId: string }> };
const load = cache(cardByShareId);
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const id = (await params).shareId, d = await load(id);
  if (!d) return { title: "Card not found" };
  const title = `${d.name} is a ${d.title}`, description = `${d.total.toLocaleString("en-IN")} Doracakes at Dora-Code by Accelerate RVCE.`, images = [{ url: `${await baseUrl()}/api/card/${id}?size=wide`, width: 1200, height: 627 }];
  return { title, description, robots: { index: false }, openGraph: { title, description, images }, twitter: { card: "summary_large_image", title, description, images } };
}
export default async function CardPage({ params }: P) {
  const id = (await params).shareId, d = await load(id);
  if (!d) notFound();
  return <main className="mx-auto grid max-w-xl gap-5 px-3 py-8 text-center"><h1 className="text-3xl">{d.name} built a gadget at Dora-Code!</h1><img src={`/api/card/${id}?size=square`} alt={`${d.name}, ${d.title}, ${d.total} Doracakes`} width={1080} height={1080} className="w-full rounded-card border-3 border-primary" /><p>Dora-Code is a hands-on vibe-coding workshop by Accelerate RVCE.</p></main>;
}
