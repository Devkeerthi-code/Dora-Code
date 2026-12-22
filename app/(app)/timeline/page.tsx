import { Timeline } from "@/components/dashboard";
import { T } from "@/components/site";
export const metadata = { title: "Time Machine" };
export default function Page() { return <div className="grid gap-5"><h1 className="text-3xl sm:text-4xl"><T k="timeline.heading" /></h1><Timeline /></div>; }
