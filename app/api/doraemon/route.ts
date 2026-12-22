import { z } from "zod";
import { handler, parse } from "@/lib/action";
import { aiReady, anthropic, estimateCost, gemini, geminiChunks, helperModel, onGemini } from "@/lib/ai";
import { requireActor } from "@/lib/auth";
import { evaluateBadges } from "@/lib/badge-awards";
import { asStudent, sql } from "@/lib/db";
import { Friendly } from "@/lib/errors";
import { HELPER_SYSTEM, LEVELS, taskContext } from "@/lib/helper-prompt";
import { getSite } from "@/lib/site";

export const maxDuration = 120;
const schema = z.object({
  task_id: z.uuid().nullable(), level: z.enum(["hint", "steps", "answer"]), message: z.string().trim().min(1, "Type a question first.").max(6000, "That's very long! Paste just the important part."),
  draft: z.string().max(8000).default(""),
});

export const POST = handler(async (req) => {
  const actor = await requireActor("student");
  const d = parse(schema, await req.json().catch(() => ({})));
  if (!aiReady()) throw new Friendly("Doraemon is taking a nap right now. Tap “I'm stuck” and a volunteer will help you.", 503);
  const [ok] = await sql`select hit_rate_limit(${`helper:${actor.id}`}, 20, 600) ok`;
  if (!ok.ok) throw new Friendly("Doraemon is eating a dorayaki, try again in a minute.", 429);

  // Read as the student, so the helper can only ever know what this student is allowed to see.
  const { task, twist, history } = await asStudent(actor.id, async (tx) => ({
    task: d.task_id ? (await tx`select title, story, instructions, checklist, beginner_help, starter_prompt from tasks where id = ${d.task_id}`)[0] : undefined,
    twist: d.task_id ? (await tx`select title, body from twists where task_id = ${d.task_id} order by fired_at desc limit 1`)[0] : undefined,
    history: (await tx`select role, body from helper_messages where task_id is not distinct from ${d.task_id} order by id desc limit 12`).reverse(),
  }));
  if (d.task_id && !task) throw new Friendly("This mission isn't open right now.");
  const cost = (await getSite()).settings.toggles.hint_cost;
  await sql`insert into helper_messages(user_id, task_id, role, level, body) values (${actor.id}, ${d.task_id}, 'user', ${d.level}, ${d.message})`;
  await evaluateBadges(actor.id);

  const model = helperModel();
  while (history.length && history[0].role !== "user") history.shift();
  const ask = `${LEVELS[d.level]}\n\n<draft>\n${d.draft || "(nothing typed yet)"}\n</draft>\n\n<question>\n${d.message}\n</question>`;
  // Both answer the same way: yield text as it arrives, then the token counts and whether the model refused.
  async function* reply(): AsyncGenerator<string, { input: number; output: number; refused: boolean }> {
    if (onGemini()) {
      const res = await gemini(model, {
        systemInstruction: { parts: [{ text: HELPER_SYSTEM }, { text: taskContext(task, twist) }] },
        contents: [...history.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.body as string }] })), { role: "user", parts: [{ text: ask }] }],
        generationConfig: { maxOutputTokens: 4000, thinkingConfig: { thinkingLevel: "low" } },
      }, true) as Response;
      const end = { input: 0, output: 0, refused: false };
      for await (const c of geminiChunks(res)) { if (c.text) yield c.text; end.input = c.input || end.input; end.output = c.output || end.output; end.refused ||= c.refused; }
      return end;
    }
    const stream = anthropic().messages.stream({
      model, max_tokens: 4000, output_config: { effort: "low" }, system: [{ type: "text", text: HELPER_SYSTEM }, { type: "text", text: taskContext(task, twist) }],
      messages: [...history.map((m) => ({ role: m.role as "user" | "assistant", content: m.body as string })), { role: "user", content: ask }],
    });
    for await (const e of stream) if (e.type === "content_block_delta" && e.delta.type === "text_delta") yield e.delta.text;
    const m = await stream.finalMessage();
    return { input: m.usage.input_tokens, output: m.usage.output_tokens, refused: m.stop_reason === "refusal" };
  }
  const enc = new TextEncoder();
  return new Response(new ReadableStream({
    async start(ctrl) {
      let text = "", open = true;
      const say = (s: string) => { text += s; if (open) try { ctrl.enqueue(enc.encode(s)); } catch { open = false; } };
      try {
        const it = reply();
        let r = await it.next();
        while (!r.done) { say(r.value); r = await it.next(); }
        const end = r.value;
        if (end.refused || !text) say("Hmm, I can't help with that one. Ask me about your mission, Git, your AI tool, design or going live!");
        await sql`insert into ai_usage(purpose, model, input_tokens, output_tokens, cost_usd, ref) values ('helper', ${model}, ${end.input}, ${end.output}, ${estimateCost(model, end.input, end.output)}, ${actor.id})`;
        if (cost && d.task_id) await sql`insert into point_ledger(user_id, task_id, component, points, reason, awarded_by) values (${actor.id}, ${d.task_id}, 'hint', ${-cost}, 'Asked Doraemon for help', 'system')`;
      } catch (e) {
        console.error("helper failed:", e instanceof Error ? e.name : "unknown");
        say(`${text ? "\n\n" : ""}Oops, my antenna lost the signal. Ask me again, or tap “I'm stuck” to call a volunteer.`);
      }
      await sql`insert into helper_messages(user_id, task_id, role, level, body) values (${actor.id}, ${d.task_id}, 'assistant', ${d.level}, ${text})`;
      if (open) ctrl.close();
    },
  }), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
});
/** This student's own chat for one mission. */
export const GET = handler(async (req) => {
  const actor = await requireActor("student");
  const task = parse(z.uuid().nullable(), new URL(req.url).searchParams.get("task"));
  return Response.json(await asStudent(actor.id, (tx) => tx`select role, body from helper_messages where task_id is not distinct from ${task} order by id desc limit 40`).then((r) => [...r].reverse()));
});
