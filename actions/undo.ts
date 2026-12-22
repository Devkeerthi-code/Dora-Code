"use server";
import { after } from "next/server";
import { z } from "zod";
import { action } from "@/lib/action";
import { refreshBoard, settleClosed } from "@/lib/award";
import { publish } from "@/lib/realtime";
import { forgetSite } from "@/lib/site";
import { undoChanges } from "@/lib/undo";

export const undoChange = action("operator", z.object({ id: z.uuid() }), async ({ id }, actor) => {
  const students = await undoChanges(id, actor);
  forgetSite();
  for (const what of ["event", "site", "leaderboard"] as const) await publish("all", what);
  for (const what of ["grading", "people", "finale"] as const) await publish("staff", what);
  for (const s of students.slice(0, 200)) await publish(s, "me");
  after(async () => { await settleClosed(); await refreshBoard(); });
});
