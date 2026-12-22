import Link from "next/link";
import { Card } from "@/components/ui";
import { buttonVariants } from "@/components/ui/variants";
import { pageActor } from "@/lib/auth";
export default async function Start() {
  await pageActor("master");
  return <><h1 className="text-3xl">Change anything, no code needed</h1><div className="grid gap-4 md:grid-cols-2">
    <Card className="grid content-start gap-3"><h2 className="text-xl">Edit words and pictures</h2><p>Open a real page and press “Edit this page”. Then click any outlined text to change it, or any outlined picture to replace it.</p><div className="flex flex-wrap gap-2"><Link className={buttonVariants()} href="/">Student home page</Link><Link className={buttonVariants({ variant: "outline" })} href="/login?preview=1">Login page</Link><Link className={buttonVariants({ variant: "outline" })} href="/leaderboard">Leaderboard</Link><Link className={buttonVariants({ variant: "outline" })} href="/profile">Profile</Link></div></Card>
    <Card className="grid content-start gap-3"><h2 className="text-xl">Before you change a lot</h2><p>Save a version first. You can go back to it with one click.</p><div><Link className={buttonVariants({ variant: "outline" })} href="/master/history">Save a version</Link></div></Card></div></>;
}
