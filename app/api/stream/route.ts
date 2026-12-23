import { allowed, getActor } from "@/lib/auth";
import { join, lastSignal, type Signal } from "@/lib/realtime";
import { runDueJobs } from "@/lib/ticks";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Server-sent events. The browser reconnects by itself whenever a stream ends. */
export async function GET(req: Request) {
  const actor = await getActor();
  const enc = new TextEncoder();
  let stop = () => {};
  const body = new ReadableStream({
    async start(ctrl) {
      let open = true;
      const write = (s: string) => { if (open) try { ctrl.enqueue(enc.encode(s)); } catch { stop(); } };
      const leave = await join({ userId: actor?.id ?? null, staff: !!actor && allowed(actor, "staff"), send: (s: Signal) => write(`data: ${JSON.stringify({ type: s.type, v: s.v, all: s.to === "all" })}\n\n`) });
      const beat = setInterval(() => write(": hi\n\n"), 20_000);
      const end = setTimeout(() => stop(), 280_000 - Math.random() * 60_000); // spread out so 1,000 reconnects never land together
      stop = () => {
        if (!open) return;
        open = false; clearInterval(beat); clearTimeout(end); leave();
        try { ctrl.close(); } catch { /* already closed by the browser */ }
      };
      req.signal.addEventListener("abort", stop);
      if (req.signal.aborted) return stop();
      write(`retry: 2000\n\ndata: ${JSON.stringify({ type: "hello", v: lastSignal() })}\n\n`);
      void runDueJobs(); // the stream stays open for minutes, so the jobs run alongside it rather than after it
    },
    cancel() { stop(); },
  });
  return new Response(body, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" } });
}
