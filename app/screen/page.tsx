import { BigScreen } from "@/components/big-screen";
import { getScreen } from "@/lib/screen";
export const metadata = { title: "Big screen" };
export default async function Page() { return <BigScreen initial={await getScreen()} />; }
