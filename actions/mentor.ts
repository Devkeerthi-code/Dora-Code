"use server";
import { after } from "next/server";
import { z } from "zod";
import { action, audit } from "@/lib/action";
import { refreshBoard, settleClosed } from "@/lib/award";
import { markWork } from "@/lib/mentors";
import { publish } from "@/lib/realtime";

const markInput = z.object({
  id: z.uuid(), version: z.number().int().min(1), mission: z.number().int("Use whole Doracakes.").min(0), creativity: z.number().int("Use whole Doracakes.").min(0),
  feedback: z.string().trim().max(600, "Keep the note under 600 characters."),
});
export const markSubmission = action("mentor", markInput, async (input, actor) => {
  const { student, title } = await markWork(actor, input);
  await audit(actor, "marked by mentor", `${student}: ${title}`, null, { mission: input.mission, creativity: input.creativity });
  after(async () => { await publish("staff", "grading"); await settleClosed(); await refreshBoard(); });
});
