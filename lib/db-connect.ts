import { EventEmitter } from "node:events";
import type { Options as PgOptions } from "postgres";

type Options = PgOptions<Record<string, never>>;

type Link = { url: string; options: Pick<Options, "ssl" | "socket"> };

// Some networks (college and office Wi-Fi) block the database port 5432 but allow normal web traffic.
// With DATABASE_TRANSPORT=websocket the app talks to Neon through its WebSocket endpoint on port 443 instead.
// The WebSocket is already encrypted, so the Postgres connection inside it skips its own TLS.
const viaWebSocket = () => process.env.DATABASE_TRANSPORT === "websocket";

/** A socket-like wrapper around a WebSocket, in the shape the postgres library expects from a custom socket. */
async function neonSocket(_options: unknown, host: string) {
  if (typeof WebSocket === "undefined") throw new Error("DATABASE_TRANSPORT=websocket needs Node 22 or newer");
  // A short network drop shouldn't turn into an error page: try three times before giving up.
  for (let tries = 1; ; tries++) {
    try { return await openSocket(host); } catch (e) { if (tries === 3) throw e; await new Promise((ok) => setTimeout(ok, 700 * tries)); }
  }
}
function openSocket(host: string) {
  return new Promise<EventEmitter>((resolve, reject) => {
    const ws = new WebSocket(`wss://${host}/v2`);
    ws.binaryType = "arraybuffer";
    let open = false;
    const s = Object.assign(new EventEmitter(), {
      write: (d: Uint8Array | string) => { if (ws.readyState === WebSocket.OPEN) ws.send(typeof d === "string" ? Buffer.from(d) : d); return true; },
      end: (d?: Uint8Array) => { if (d) s.write(d); ws.close(); },
      destroy: () => ws.close(),
      // shortcut: no back-pressure, fine for the small result sets this app reads; switch to a stream wrapper if large exports stall.
      pause() {}, resume() {}, setKeepAlive() {}, setNoDelay() {}, ref() {}, unref() {},
    });
    ws.onopen = () => { open = true; resolve(s); };
    ws.onmessage = (m) => s.emit("data", Buffer.from(m.data as ArrayBuffer));
    ws.onerror = () => { const e = new Error(`Could not reach the database over WebSocket (${host})`); if (open) s.emit("error", e); else reject(e); };
    ws.onclose = () => s.emit("close");
  });
}

/** The connection string and options to use, so every connection in the app goes the same way. */
export function connection(url: string): Link {
  if (!viaWebSocket()) return { url, options: {} };
  const u = new URL(url);
  // TLS settings belong to a direct connection; over the WebSocket they would make the database ask for a second TLS layer.
  u.searchParams.delete("sslmode"); u.searchParams.delete("channel_binding");
  return { url: u.toString(), options: { ssl: false, socket: neonSocket as unknown as Options["socket"] } }; // the wrapper has every method the library calls
}
