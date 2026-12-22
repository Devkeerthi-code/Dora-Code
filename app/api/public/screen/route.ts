import { handler } from "@/lib/action";
import { getScreen } from "@/lib/screen";
export const GET = handler(async () => Response.json(await getScreen(), { headers: { "Cache-Control": "public, max-age=0, s-maxage=2" } }));
