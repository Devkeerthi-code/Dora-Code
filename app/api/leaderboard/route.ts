import { handler } from "@/lib/action";
import { requireActor } from "@/lib/auth";
import { getBoard } from "@/lib/leaderboard";
import { getSite } from "@/lib/site";

export const GET = handler(async (req) => {
  const actor = await requireActor("student");
  const { toggles } = (await getSite()).settings;
  if (!toggles.leaderboard_visible) return Response.json({ rows: [], me: null, count: 0 });
  const q = new URL(req.url).searchParams, all = (await getBoard(q.get("v") ?? "")).map(({ user_id, name, nickname, ...r }) => ({ ...r, name: toggles.real_names ? name || nickname : nickname, mine: user_id === actor.id }));
  const full = q.has("full");
  return Response.json({ rows: full ? all : all.slice(0, 3), me: all.find((r) => r.mine) ?? null, count: all.length });
});
