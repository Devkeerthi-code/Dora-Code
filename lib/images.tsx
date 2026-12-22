import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { CSSProperties, ReactNode } from "react";
import QRCode from "qrcode";
import { Icon } from "@/components/icons";
import { embed, type CardData, type CertData } from "./finale-data";

const font = (f: string) => readFile(join(process.cwd(), "assets", f));
let fonts: Promise<NonNullable<ConstructorParameters<typeof ImageResponse>[1]>["fonts"]> | undefined;
const loadFonts = () => (fonts ??= Promise.all([font("Baloo-Bold.ttf"), font("Nunito-Regular.ttf"), font("Nunito-Bold.ttf")]).then(([b, r, n]) => [
  { name: "Baloo", data: b, weight: 700, style: "normal" }, { name: "Nunito", data: r, weight: 400, style: "normal" }, { name: "Nunito", data: n, weight: 700, style: "normal" }]));
const INK = "#0F2A3F";
const Row = ({ children, style }: { children: ReactNode; style?: CSSProperties }) => <div style={{ display: "flex", alignItems: "center", ...style }}>{children}</div>;
const MISSION_ICONS = ["pocket", "robot", "camera", "team", "clock"];
const png = new Map<string, Promise<string>>();
/** Each svg drawn inside an image costs ~130 ms, so every icon is drawn to a small PNG once and reused (a certificate went from 11 s to under 1 s). */
function iconPng(name: string, size: number) {
  const key = `${name}@${size}`;
  if (!png.has(key)) {
    const p = new ImageResponse(<div style={{ display: "flex" }}><Icon name={name} size={size} /></div>, { width: size, height: size }).arrayBuffer().then((b) => `data:image/png;base64,${Buffer.from(b).toString("base64")}`);
    p.catch(() => png.delete(key));
    png.set(key, p);
  }
  return png.get(key)!;
}
/** Draws the listed icons first, then hands back a function that places them. */
async function icons(list: [string, number][]) {
  const urls = new Map(await Promise.all(list.map(async ([n, z]) => [`${n}@${Math.round(z)}`, await iconPng(n, Math.round(z))] as const)));
  return function place(name: string, size: number) { return <img src={urls.get(`${name}@${Math.round(size)}`)} alt="" width={Math.round(size)} height={Math.round(size)} />; };
}

export async function cardImage(d: CardData, wide: boolean) {
  const [avatar, logos, badgeArt] = await Promise.all([d.avatar.startsWith("file:") ? embed(d.avatar) : null, Promise.all(d.logos.map(embed)), Promise.all(d.badges.map((b) => (b.image ? embed(b.image) : null)))]);
  const W = wide ? 1200 : 1080, H = wide ? 627 : 1080, a = wide ? 150 : 200, t = d.theme;
  const I = await icons([["bell", wide ? 46 : 60], ["dorayaki", wide ? 66 : 88], ...(avatar ? [] : [[d.avatar.slice(7), a * 0.66] as [string, number]]), ...MISSION_ICONS.map((m) => [m, wide ? 44 : 62] as [string, number]), ...d.badges.map((b) => [b.icon, wide ? 54 : 78] as [string, number])]);
  const nameSize = Math.min(wide ? 60 : 78, Math.floor((wide ? 900 : 1300) / Math.max(10, d.name.length)));
  const brand = <Row style={{ justifyContent: "space-between", width: "100%", padding: wide ? "26px 48px 0" : "48px 64px 0", fontFamily: "Baloo", color: INK, fontSize: wide ? 32 : 40 }}>
    <Row style={{ gap: 14 }}>{logos[0] ? <img src={logos[0]} alt="" height={wide ? 54 : 74} /> : <>{I("bell", wide ? 46 : 60)}Dora-Code</>}</Row>{logos[1] ? <img src={logos[1]} alt="" height={wide ? 50 : 68} /> : <Row>Accelerate RVCE</Row>}</Row>;
  const who = <Row style={{ flexDirection: "column", justifyContent: "center", width: wide ? 520 : "100%" }}>
    <Row style={{ width: a, height: a, borderRadius: a, border: `8px solid ${t.bell}`, background: "#E7F5FD", justifyContent: "center", overflow: "hidden" }}>{avatar ? <img src={avatar} alt="" width={a} height={a} style={{ objectFit: "cover" }} /> : I(d.avatar.slice(7), a * 0.66)}</Row>
    <Row style={{ fontFamily: "Baloo", fontSize: nameSize, color: INK, marginTop: 8, textAlign: "center" }}>{d.name}</Row>
    <Row style={{ background: t.door, color: INK, borderRadius: 99, padding: "6px 26px", fontWeight: 700, fontSize: wide ? 24 : 34 }}>{d.title}</Row></Row>;
  const stats = <Row style={{ flexDirection: "column", justifyContent: "center", gap: wide ? 14 : 24, width: wide ? 520 : "100%" }}>
    <Row style={{ gap: 18, fontFamily: "Baloo", fontSize: wide ? 68 : 92, color: t.accent, lineHeight: 1 }}>{I("dorayaki", wide ? 66 : 88)}{d.total.toLocaleString("en-IN")}<Row style={{ fontSize: wide ? 28 : 38, color: INK }}>Doracakes</Row></Row>
    {d.showRank && <Row style={{ fontSize: wide ? 26 : 36, fontWeight: 700, color: INK }}>{`#${d.rank} of ${d.count}`}</Row>}
    <Row style={{ gap: 14 }}>{MISSION_ICONS.map((icon, i) => <Row key={icon} style={{ width: wide ? 64 : 92, height: wide ? 64 : 92, borderRadius: 20, justifyContent: "center", background: d.missions.includes(i + 1) ? t.bell : "#E3EBF0", opacity: d.missions.includes(i + 1) ? 1 : 0.4 }}>{I(icon, wide ? 44 : 62)}</Row>)}</Row>
    {d.badges.length > 0 && <Row style={{ gap: 22, justifyContent: "center" }}>{d.badges.map((b, i) => <Row key={b.name} style={{ flexDirection: "column", width: wide ? 150 : 210, fontSize: wide ? 17 : 24, fontWeight: 700, color: INK, textAlign: "center" }}>{badgeArt[i] ? <img src={badgeArt[i]} alt="" width={wide ? 54 : 78} height={wide ? 54 : 78} /> : I(b.icon, wide ? 54 : 78)}<Row style={{ textAlign: "center", justifyContent: "center" }}>{b.name}</Row></Row>)}</Row>}</Row>;
  return new ImageResponse(<div style={{ width: W, height: H, display: "flex", flexDirection: "column", alignItems: "center", background: "#8FD0F5", fontFamily: "Nunito" }}>{brand}
    <div style={{ display: "flex", flexDirection: wide ? "row" : "column", alignItems: "center", justifyContent: "center", gap: wide ? 0 : 26, width: W - (wide ? 90 : 110), flexGrow: 1, margin: wide ? "18px 0 28px" : "28px 0 48px", padding: wide ? "10px 20px" : "24px 30px 60px", background: "#fff", border: `8px solid ${t.primary}`, borderRadius: wide ? "24px 24px 150px 150px" : "30px 30px 260px 260px" }}>{who}{stats}</div>
  </div>, { width: W, height: H, fonts: await loadFonts() });
}

export async function certificateImage(d: CertData, verifyUrl: string) {
  const s = d.settings, W = 2000, H = 1414, EDGE = ["bell", "door", "propeller", "dorayaki", "clock", "pocket"];
  const I = await icons([...EDGE.map((n) => [n, 50] as [string, number]), ["bell", 70], ["dorayaki", 46]]);
  const [qr, logos, signs] = await Promise.all([QRCode.toDataURL(verifyUrl, { margin: 1, width: 360, color: { dark: INK, light: "#ffffff" } }), Promise.all(d.logos.map(embed)), Promise.all(s.signatories.map((x) => (x.image ? embed(x.image) : null)))]);
  const edge = (n: number, dir: "row" | "column", at: CSSProperties) => <div style={{ position: "absolute", display: "flex", flexDirection: dir, justifyContent: "space-between", ...at }}>{Array.from({ length: n }, (_, i) => <Row key={i}>{I(EDGE[i % 6], 50)}</Row>)}</div>;
  const nameSize = Math.min(128, Math.floor(2700 / Math.max(12, d.name.length)));
  return new ImageResponse(<div style={{ width: W, height: H, display: "flex", background: "#EAF6FD", fontFamily: "Nunito", color: INK, position: "relative" }}>
    {edge(23, "row", { top: 22, left: 40, width: W - 80 })}{edge(23, "row", { bottom: 22, left: 40, width: W - 80 })}{edge(14, "column", { top: 100, bottom: 100, left: 22, height: H - 200 })}{edge(14, "column", { top: 100, bottom: 100, right: 22, height: H - 200 })}
    <div style={{ position: "absolute", top: 92, left: 92, width: W - 184, height: H - 184, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "space-between", background: "#fff", border: `8px solid ${s.border}`, borderRadius: 40, padding: "38px 80px" }}>
      <Row style={{ width: "100%", justifyContent: "space-between", fontFamily: "Baloo", fontSize: 42 }}><Row style={{ gap: 16 }}>{logos[0] ? <img src={logos[0]} alt="" height={90} /> : <>{I("bell", 70)}Dora-Code</>}</Row>{logos[1] ? <img src={logos[1]} alt="" height={86} /> : <Row>{s.organisation}</Row>}</Row>
      <Row style={{ flexDirection: "column" }}><Row style={{ fontFamily: "Baloo", fontSize: 88, color: d.excellent ? s.highlight : s.border, lineHeight: 1.1 }}>{d.excellent ? s.excellence_heading : s.heading}</Row><Row style={{ fontSize: 40, fontWeight: 700 }}>{s.event_title}</Row></Row>
      <Row style={{ flexDirection: "column" }}><Row style={{ fontSize: 34 }}>{s.intro}</Row><Row style={{ fontFamily: "Baloo", fontSize: nameSize, lineHeight: 1.25, borderBottom: `6px solid ${s.highlight}`, padding: "0 40px" }}>{d.name}</Row><Row style={{ fontSize: 34, fontWeight: 700, marginTop: 10 }}>{[d.usn, d.course].filter(Boolean).join("  ·  ")}</Row></Row>
      <Row style={{ flexDirection: "column", fontSize: 34, textAlign: "center" }}><Row style={{ maxWidth: 1400, textAlign: "center", justifyContent: "center" }}>{s.body}</Row><Row style={{ fontWeight: 700, color: s.border, marginTop: 8 }}>{s.skills}</Row><Row style={{ gap: 12, marginTop: 8, fontWeight: 700 }}>{I("dorayaki", 46)}{`${d.total.toLocaleString("en-IN")} Doracakes earned`}</Row></Row>
      <Row style={{ width: "100%", justifyContent: "space-between", alignItems: "flex-end" }}>
        <Row style={{ flexDirection: "column", alignItems: "flex-start", fontSize: 28, width: 360 }}><Row style={{ fontWeight: 700 }}>{d.date}</Row><Row>{s.organisation}</Row></Row>
        <Row style={{ gap: 60, alignItems: "flex-end" }}>{s.signatories.map((x, i) => <Row key={i} style={{ flexDirection: "column", width: 290, fontSize: 26 }}>{signs[i] ? <img src={signs[i]} alt="" height={90} style={{ maxWidth: 270, objectFit: "contain" }} /> : <Row style={{ height: 90 }}>{" "}</Row>}<Row style={{ borderTop: `3px solid ${INK}`, width: "100%", justifyContent: "center", fontWeight: 700 }}>{x.name}</Row><Row>{x.role}</Row></Row>)}</Row>
        <Row style={{ gap: 18, width: 360, justifyContent: "flex-end", fontSize: 22 }}><Row style={{ flexDirection: "column", alignItems: "flex-end" }}><Row>Scan to verify</Row><Row style={{ fontWeight: 700 }}>{d.certId}</Row></Row><img src={qr} alt="" width={150} height={150} /></Row>
      </Row>
    </div></div>, { width: W, height: H, fonts: await loadFonts() });
}
