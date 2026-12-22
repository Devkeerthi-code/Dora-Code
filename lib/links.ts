import { lookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";

// Students choose these addresses, so the server must never be talked into calling private networks.
const blocked = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) blocked.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [["::", 96], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8], ["64:ff9b::", 96], ["2002::", 16]] as const) blocked.addSubnet(net, bits, "ipv6");
export function isPrivateAddress(ip: string) {
  if (/^::ffff:/i.test(ip)) return true;
  return isIP(ip) === 0 || blocked.check(ip, isIP(ip) === 6 ? "ipv6" : "ipv4");
}
// Checked at connection time, so a name that changes its answer between check and use can't slip through.
const safeLookup: LookupFunction = (host, opts, cb) => lookup(host, { ...opts, all: true }, (err, found) => {
  if (err) return cb(err, "", 4);
  if (!found.length || found.some((a) => isPrivateAddress(a.address))) return cb(new Error("private address"), "", 4);
  if (opts.all) (cb as unknown as (e: null, a: typeof found) => void)(null, found);
  else cb(null, found[0].address, found[0].family);
});

export async function pageStatus(raw: string, hops = 5): Promise<number | null> {
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!["http:", "https:"].includes(url.protocol) || url.username || (isIP(host) && isPrivateAddress(host))) return null;
  const res = await new Promise<{ status: number; location?: string } | null>((done) => {
    const req = (url.protocol === "https:" ? https : http).get(url, { lookup: safeLookup, agent: false, headers: { "User-Agent": "Mozilla/5.0 (compatible; link-check)" } }, (r) => {
      done({ status: r.statusCode ?? 0, location: r.headers.location });
      r.destroy();
    });
    const timer = setTimeout(() => req.destroy(new Error("timeout")), 8000);
    req.on("error", () => done(null));
    req.on("close", () => clearTimeout(timer));
  });
  if (!res) return null;
  if (res.status >= 300 && res.status < 400 && res.location) return hops > 0 && URL.canParse(res.location, url) ? pageStatus(new URL(res.location, url).href, hops - 1) : null;
  return res.status;
}

export type RepoFacts = { checked: boolean; exists?: boolean; commits?: number; branches?: string[]; has_readme?: boolean };
export function parseRepo(raw: string) {
  const m = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i.exec(raw.trim());
  return m ? { owner: m[1], repo: m[2] } : null;
}
export async function repoFacts(raw: string): Promise<RepoFacts> {
  const r = parseRepo(raw);
  if (!r) return { checked: true, exists: false };
  const get = (path: string) => fetch(`https://api.github.com/repos/${r.owner}/${r.repo}${path}`, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "link-check", ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) }, signal: AbortSignal.timeout(8000),
  });
  try {
    const main = await get("");
    if (main.status === 404) return { checked: true, exists: false };
    if (!main.ok) return { checked: false }; // GitHub's hourly limit: say "unknown", never "missing"
    const [commits, branches, readme] = await Promise.all([get("/commits?per_page=1"), get("/branches?per_page=100"), get("/readme")]);
    const last = /[?&]page=(\d+)>; rel="last"/.exec(commits.headers.get("link") ?? "")?.[1];
    return {
      checked: true, exists: true, commits: commits.ok ? (last ? Number(last) : ((await commits.json()) as unknown[]).length) : 0,
      branches: branches.ok ? ((await branches.json()) as { name: string }[]).map((b) => b.name).slice(0, 30) : [], has_readme: readme.ok,
    };
  } catch { return { checked: false }; }
}
