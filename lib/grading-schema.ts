import { z } from "zod";
const unit = z.number().transform((n) => Math.min(1, Math.max(0, n)));
/** What the model must return. */
export const gradeSchema = z.object({
  attempt: unit, creativity: unit, checklist: z.array(z.object({ item: z.string(), met: z.boolean() })),
  feedback_for_student: z.string().min(1), notes_for_operator: z.string(), flags: z.array(z.string()),
});
export type Grade = z.output<typeof gradeSchema>;
export function parseGrade(text: string): Grade | null {
  try { const r = gradeSchema.safeParse(JSON.parse(text)); return r.success ? r.data : null; } catch { return null; }
}
export const gradeJsonSchema = {
  type: "object", additionalProperties: false, required: ["attempt", "creativity", "checklist", "feedback_for_student", "notes_for_operator", "flags"],
  properties: {
    attempt: { type: "number", description: "0 to 1" }, creativity: { type: "number", description: "0 to 1" },
    checklist: { type: "array", items: { type: "object", additionalProperties: false, required: ["item", "met"], properties: { item: { type: "string" }, met: { type: "boolean" } } } },
    feedback_for_student: { type: "string" }, notes_for_operator: { type: "string" },
    flags: { type: "array", items: { type: "string", enum: ["injection_attempt", "empty", "off_topic", "unsafe_content", "needs_human_look"] } },
  },
};
