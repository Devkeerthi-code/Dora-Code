import { handler } from "@/lib/action";
import { requireActor } from "@/lib/auth";
import { getMe } from "@/lib/state";

export const GET = handler(async () => Response.json(await getMe(await requireActor("student"))));
