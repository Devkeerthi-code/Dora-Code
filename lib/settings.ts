import { z } from "zod";

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Colours must look like #1E9BE8.");
export const FONTS = ["Baloo 2", "Fredoka", "Nunito", "Quicksand", "Poppins", "Comic Neue", "Atkinson Hyperlegible", "Noto Sans"] as const;
/** Pages that can have their own background, and the paths each one covers. */
export const BG_PAGES = ["login", "home", "missions", "leaderboard", "gallery", "timeline", "profile", "finale", "screen", "staff"] as const;
export const BG_PAGE_NAMES: Record<(typeof BG_PAGES)[number], string> = { login: "Login and password pages", home: "Student home", missions: "Missions", leaderboard: "Leaderboard", gallery: "Gallery", timeline: "Timeline", profile: "Profile", finale: "Finale", screen: "Big screen", staff: "Operator, master and mentor pages" };
export function bgPageFor(path: string): (typeof BG_PAGES)[number] | null {
  const first = path.split("/")[1] ?? "";
  if (first === "") return "home";
  if (["login", "forgot", "reset", "verify", "setup"].includes(first)) return "login";
  if (first === "task") return "missions";
  if (first === "operator" || first === "master" || first === "mentor") return "staff";
  return (BG_PAGES as readonly string[]).includes(first) ? (first as (typeof BG_PAGES)[number]) : null;
}
export const PATTERNS = ["sketches", "screentone", "clouds", "dots", "bells", "plain"] as const;
export const QUESTION_TYPES = ["rating", "single", "multi", "short", "long"] as const;
export const SECTION_TYPES = ["hero", "announcement", "tasks", "leaderboard", "timeline", "text", "image"] as const;

export const themeSchema = z.object({
  // An animation studio desk: teal screen-tone, studio red, index-tab orange and pink. Each pairs with its text colour at AA or better.
  primary: hex.default("#1C7F98"), accent: hex.default("#E60000"), bell: hex.default("#FFC93C"), door: hex.default("#F06D8C"),
  background: hex.default("#29A2BD"), card: hex.default("#FFFFFF"), text: hex.default("#0F2A3F"),
  heading_font: z.enum(FONTS).default("Fredoka"), body_font: z.enum(FONTS).default("Nunito"),
  radius: z.number().min(0).max(40).default(16), pattern: z.enum(PATTERNS).default("sketches"),
  // Organisers' own pictures, shown behind the welcome page. Only uploaded files, never bundled art.
  hero_images: z.array(z.string().regex(/^file:[0-9a-f-]{36}$/)).max(6).default([]),
  // One full-page background picture per page, from the organisers' uploads; pages without one keep the pattern.
  backgrounds: z.partialRecord(z.enum(BG_PAGES), z.string().regex(/^file:[0-9a-f-]{36}$/)).default({}),
  // Organisers' character pictures; one of them "says" each announcement.
  speakers: z.array(z.string().regex(/^file:[0-9a-f-]{36}$/)).max(8).default([]),
});
export const sectionSchema = z.object({
  id: z.string().min(1).max(40), type: z.enum(SECTION_TYPES), visible: z.boolean(),
  text: z.string().max(5000).optional(), image: z.string().max(200).optional(), alt: z.string().max(200).optional(),
});
const s = (id: (typeof SECTION_TYPES)[number]) => ({ id, type: id, visible: true });
export const questionSchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]{1,40}$/i), type: z.enum(QUESTION_TYPES), label: z.string().trim().min(1, "Every question needs some text.").max(300),
  required: z.boolean(), options: z.array(z.string().trim().min(1).max(100)).max(12).optional(),
}).refine((q) => !["single", "multi"].includes(q.type) || (q.options?.length ?? 0) >= 2, "Choice questions need at least 2 options.");

const missions = ["The 4D Pocket Blueprint", "The AI Invention Machine", "The Anywhere Door Makeover", "The Mini-Dora Army", "The Time Machine Launch"];

export const settingsSchemas = {
  theme: themeSchema,
  sections: z.object({
    login: z.array(sectionSchema).max(20).default([s("hero"), { ...s("announcement"), visible: false }]),
    dashboard: z.array(sectionSchema).max(20).default([s("hero"), s("announcement"), s("tasks"), s("leaderboard"), s("timeline")]),
  }),
  toggles: z.object({
    leaderboard_visible: z.boolean().default(true), real_names: z.boolean().default(true), freeze_leaderboard: z.boolean().default(false),
    ai_grading: z.boolean().default(true), allow_resubmission: z.boolean().default(true), sound_effects: z.boolean().default(true),
    feedback_required: z.boolean().default(true), rank_on_card: z.boolean().default(true), hint_cost: z.number().int().min(0).max(50).default(0),
  }),
  event: z.object({ name: z.string().max(100).default("Dora-Code"), starts_at: z.string().max(40).default(""), date_label: z.string().max(60).default("") }),
  finale: z.object({ feedback_open: z.boolean().default(false), cards_released: z.boolean().default(false), certificates_released: z.boolean().default(false) }),
  checkin: z.object({ open: z.boolean().default(false), bonus: z.number().int().min(0).max(100).default(10) }),
  gallery: z.object({ open: z.boolean().default(false) }),
  feedback: z.object({ questions: z.array(questionSchema).max(20).default([
    { id: "rating", type: "rating", label: "How was Dora-Code overall?", required: true },
    { id: "favourite", type: "single", label: "Which mission did you enjoy most?", required: true, options: missions },
    { id: "hardest", type: "single", label: "Which mission was the hardest?", required: true, options: missions },
    { id: "helper", type: "rating", label: "How helpful was Ask Doraemon?", required: true },
    { id: "recommend", type: "single", label: "Would you recommend Dora-Code to a friend?", required: true, options: ["Yes", "Maybe", "No"] },
    { id: "learned", type: "short", label: "What is one thing you learned today?", required: true },
    { id: "improve", type: "short", label: "What should we do better next time?", required: false },
  ]) }),
  certificate: z.object({
    event_title: z.string().max(120).default("Dora-Code — The Vibe Coding Challenge"), organisation: z.string().max(80).default("Accelerate RVCE"),
    heading: z.string().max(80).default("Certificate of Participation"), excellence_heading: z.string().max(80).default("Certificate of Excellence"),
    excellence_top: z.number().int().min(0).max(50).default(3), intro: z.string().max(120).default("This certificate is proudly given to"),
    body: z.string().max(300).default("for building, designing and launching a gadget of their own at a hands-on vibe-coding workshop."),
    skills: z.string().max(200).default("Git & GitHub  ·  AI-assisted coding  ·  UI/UX  ·  AI agents  ·  Deployment"),
    border: hex.default("#1C7F98"), highlight: hex.default("#E60000"),
    signatories: z.array(z.object({ name: z.string().max(60), role: z.string().max(60), image: z.string().max(200) })).max(3).default([
      { name: "Workshop Lead", role: "Dora-Code", image: "" }, { name: "Faculty Coordinator", role: "Accelerate RVCE", image: "" }]),
  }),
};
export type Settings = { [K in keyof typeof settingsSchemas]: z.output<(typeof settingsSchemas)[K]> };
export type SettingKey = keyof Settings;
export type Section = z.output<typeof sectionSchema>;
export type Question = z.output<typeof questionSchema>;

export function buildSettings(rows: { key: string; value: unknown }[]): Settings {
  const saved = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  // A bad saved value falls back to the defaults, so it can never take the site down.
  return Object.fromEntries(Object.entries(settingsSchemas).map(([k, schema]) => {
    const r = schema.safeParse(saved[k] ?? {});
    return [k, r.success ? r.data : schema.parse({})];
  })) as Settings;
}
