"use client";
import { useRouter } from "next/navigation";
import { vote } from "@/actions/extras";
import { ActButton, Card } from "./ui";
import { Icon } from "./icons";
type App = { id: string; name: string; mine: boolean; voted: boolean; url: string; hasShot: boolean };
export function Gallery({ apps }: { apps: App[] }) {
  const router = useRouter(), left = 3 - apps.filter((a) => a.voted).length;
  return <div className="grid gap-5"><header><h1 className="text-3xl sm:text-4xl">Gadget Gallery</h1><p className="text-lg" role="status">Pick your People&apos;s Choice. You have {left} {left === 1 ? "vote" : "votes"} left.</p></header>
    {apps.length ? <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{apps.map((a) => <li key={a.id}><Card className="grid gap-3">{a.hasShot ? <img src={`/api/gallery-shot/${a.id}`} alt={`${a.name}'s app`} loading="lazy" className="h-52 w-full rounded-control bg-soft object-contain" /> : <span className="grid h-52 place-items-center rounded-control bg-soft"><Icon name="clock" size={70} /></span>}
      <h2 className="text-xl">{a.name}&apos;s gadget</h2><a href={a.url} target="_blank" rel="noreferrer noopener" className="font-bold text-primary underline">Open the app</a>
      {a.mine ? <p className="font-bold">This one is yours!</p> : <ActButton variant={a.voted ? "accent" : "outline"} disabled={!a.voted && left <= 0} act={() => vote({ submission_id: a.id, on: !a.voted })} done={() => router.refresh()}>{a.voted ? "Voted ✓ (tap to undo)" : "Vote"}</ActButton>}</Card></li>)}</ul> : <Card>No apps here yet. Working Mission 05 links will show up here.</Card>}</div>;
}
