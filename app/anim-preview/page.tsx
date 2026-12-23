import { notFound } from "next/navigation";
import { Preview } from "@/components/anim/preview";

export const metadata = { title: "Animation preview", robots: { index: false } };
/** Demo page with made-up events only. Off in production unless ANIM_PREVIEW=1. */
export default function Page() {
  if (process.env.NODE_ENV === "production" && process.env.ANIM_PREVIEW !== "1") notFound();
  return <Preview />;
}
