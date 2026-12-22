import { z } from "zod";
const lines = z.array(z.string().trim().min(1).max(300)).max(20);
export const fieldSchema = z.object({
  id: z.string().regex(/^[a-z0-9_]{1,40}$/, "Each form field needs a short id using a-z, 0-9 and _."), type: z.enum(["short_text", "long_text", "url", "image", "checklist", "choice"]),
  label: z.string().trim().min(1, "Every form field needs a label.").max(200), help: z.string().max(300).optional(), required: z.boolean(), options: z.array(z.string().trim().min(1).max(200)).max(20).optional(), link: z.enum(["github", "live", "any"]).optional(),
}).refine((f) => !["checklist", "choice"].includes(f.type) || !!f.options?.length, "Checklist and multiple choice fields need options.");
export const taskSchema = z.object({
  id: z.uuid().nullable(), title: z.string().trim().min(1, "Give the mission a title.").max(120), mission_number: z.number().int().min(1).max(99).nullable(),
  story: z.string().max(3000), instructions: z.string().max(12000), checklist: lines, beginner_help: lines, starter_prompt: z.string().max(6000),
  fields: z.array(fieldSchema).min(1, "Add at least one form field, so students can submit.").max(15).refine((f) => new Set(f.map((x) => x.id)).size === f.length, "Two form fields have the same id."),
  image: z.string().regex(/^(file:[0-9a-f-]{36})?$/), has_theme_wheel: z.boolean(), max_points: z.number().int().min(1).max(10000), duration_minutes: z.number().min(1, "The timer needs at least 1 minute.").max(600),
  weights: z.object({ participation: z.number().min(0), mission: z.number().min(0), creativity: z.number().min(0), speed: z.number().min(0) }).refine((w) => w.participation + w.mission + w.creativity + w.speed === 100, "The four scoring shares must add up to 100."),
  floor_percent: z.number().int().min(0).max(100), auto_approve: z.boolean(), rubric: z.string().max(6000), example_answer: z.string().max(6000),
  twist: z.object({ title: z.string().trim().max(120), body: z.string().max(3000), bonus_points: z.number().int().min(0).max(1000) }),
});
export type TaskInput = z.input<typeof taskSchema>;
