import type { Answers, TaskField } from "./types";

const FILE = /^file:[0-9a-f-]{36}$/;
/** Checks a submission against the form the operator built. Returns clean answers, or a friendly problem. */
export function checkAnswers(fields: TaskField[], raw: Record<string, unknown>): { answers: Answers; images: string[] } | { problem: string } {
  const answers: Answers = {}, images: string[] = [];
  for (const f of fields) {
    const v = raw[f.id];
    if (f.type === "checklist") {
      const ticked = Array.isArray(v) ? (f.options ?? []).filter((o) => v.includes(o)) : [];
      if (f.required && !ticked.length) return { problem: `Tick at least one item in “${f.label}”.` };
      answers[f.id] = ticked;
      continue;
    }
    let s = typeof v === "string" ? v.trim() : "";
    if (!s) {
      if (f.required) return { problem: f.type === "image" ? `Add a picture for “${f.label}”.` : `“${f.label}” is still empty. Fill it in, then submit again.` };
      continue;
    }
    if (f.type === "url") {
      if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
      if (!URL.canParse(s) || !new URL(s).hostname.includes(".") || s.length > 500) return { problem: `“${f.label}” doesn't look like a link. Copy the whole address from your browser's top bar.` };
      if (f.link === "github" && !/^https?:\/\/(www\.)?github\.com\/[^/]+\/[^/]+/i.test(s)) return { problem: `“${f.label}” should look like https://github.com/your-name/your-gadget.` };
    }
    if (f.type === "choice" && !f.options?.includes(s)) return { problem: `Pick one of the options for “${f.label}”.` };
    if (f.type === "image") { if (!FILE.test(s)) return { problem: `The picture for “${f.label}” didn't upload. Try it once more.` }; images.push(s); }
    const max = f.type === "long_text" ? 12_000 : 500;
    if (s.length > max) return { problem: `“${f.label}” is a bit too long. Keep it under ${max.toLocaleString("en-IN")} letters.` };
    answers[f.id] = s;
  }
  if (!Object.values(answers).some((a) => a.length)) return { problem: "Your submission is empty. Fill in at least one box first." };
  return { answers, images };
}
