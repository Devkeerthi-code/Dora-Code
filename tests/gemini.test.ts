import { describe, expect, it } from "vitest";
import { geminiChunks, readGemini } from "@/lib/ai";

describe("Gemini replies", () => {
  it("keeps the visible text, skips thoughts and adds thinking tokens to the output", () => {
    const r = readGemini({
      candidates: [{ content: { parts: [{ text: "planning", thought: true }, { text: '{"a":' }, { text: "1}" }] }, finishReason: "STOP" }],
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, thoughtsTokenCount: 7 },
    });
    expect(r).toEqual({ text: '{"a":1}', input: 10, output: 12, refused: false });
  });
  it("treats a blocked prompt or a safety stop as a refusal", () => {
    expect(readGemini({ promptFeedback: { blockReason: "SAFETY" } }).refused).toBe(true);
    expect(readGemini({ candidates: [{ finishReason: "PROHIBITED_CONTENT" }] }).refused).toBe(true);
    expect(readGemini({ candidates: [{ finishReason: "MAX_TOKENS" }] }).refused).toBe(false);
  });
  it("reads a stream split in awkward places", async () => {
    const events = ['data: {"candidates":[{"content":{"parts":[{"text":"Hel"}]}}]}\r\n\r\n', 'data: {"candidates":[{"content":{"parts":[{"text":"lo"}]},"finishReason":"STOP"}],"usageMetadata":{"promptTokenCount":3,"candidatesTokenCount":2}}\r\n\r\n'];
    const raw = events.join(""), pieces = [raw.slice(0, 20), raw.slice(20, 75), raw.slice(75)];
    const res = new Response(new ReadableStream({ start(c) { for (const p of pieces) c.enqueue(new TextEncoder().encode(p)); c.close(); } }));
    const got = [];
    for await (const c of geminiChunks(res)) got.push(c);
    expect(got.map((c) => c.text).join("")).toBe("Hello");
    expect(got.at(-1)).toMatchObject({ input: 3, output: 2, refused: false });
  });
});
