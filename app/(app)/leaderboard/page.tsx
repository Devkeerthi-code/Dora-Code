import { Leaderboard } from "@/components/board";
import { T } from "@/components/site";
export const metadata = { title: "Gadget Masters" };
export default function Page() { return <div className="grid gap-5"><h1 className="text-3xl sm:text-4xl"><T k="leaderboard.heading" /></h1><Leaderboard /></div>; }
