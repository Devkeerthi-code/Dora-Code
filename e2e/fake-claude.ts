import { createServer } from "node:http";

// Stands in for the Claude API, so the tests are free, fast and always answer the same way.
createServer(async (req, res) => {
  if (req.method === "GET") return res.end("ok");
  let raw = "";
  for await (const c of req) raw += c;
  const body = JSON.parse(raw), usage = { input_tokens: 1000, output_tokens: 200 };
  if (!body.stream) {
    const grade = { attempt: 0.9, creativity: 0.6, checklist: [{ item: "Repo", met: true }], feedback_for_student: "Ooh, what a clever gadget! Next, add one picture to your README.", notes_for_operator: "Solid beginner work.", flags: [] };
    return res.setHeader("content-type", "application/json").end(JSON.stringify({ id: "msg_1", type: "message", role: "assistant", model: body.model, content: [{ type: "text", text: JSON.stringify(grade) }], stop_reason: "end_turn", stop_sequence: null, usage }));
  }
  const ask = JSON.stringify(body.messages.at(-1)), level = /full answer|complete/i.test(ask) ? "ANSWER" : /hint/i.test(ask) ? "HINT" : "STEPS";
  const send = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  res.setHeader("content-type", "text/event-stream");
  send("message_start", { message: { id: "msg_1", type: "message", role: "assistant", model: body.model, content: [], stop_reason: null, stop_sequence: null, usage } });
  send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
  for (const text of ["Here is your ", `${level} from the pocket!`]) send("content_block_delta", { index: 0, delta: { type: "text_delta", text } });
  send("content_block_stop", { index: 0 });
  send("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage });
  send("message_stop", {});
  res.end();
}).listen(3199, "127.0.0.1");
