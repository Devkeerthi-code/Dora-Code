"use client";
import { Button } from "@/components/ui";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="mx-auto grid max-w-md gap-4 p-6 pt-20 text-center"><h1 className="text-3xl">Oops, this gadget jammed.</h1><p>Your work is safe. Tap the button to try again. Still stuck? Ask a volunteer.</p><Button size="lg" onClick={reset}>Try again</Button></main>;
}
