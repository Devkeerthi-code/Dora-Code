import { Children, type ReactElement } from "react";
// Simple original drawings in the site's colours. CSS colours fall back to fixed ones so the same icons work inside generated images.
const B = "#1C7F98", R = "#E60000", Y = "#FFC93C", P = "#F06D8C", W = "#FFFFFF", K = "#0F2A3F";
const st = { stroke: K, strokeWidth: 3, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
const ICONS: Record<string, ReactElement<{ children?: ReactElement[] }>> = {
  door: <><rect x="16" y="6" width="32" height="50" rx="4" fill={P} {...st} /><rect x="22" y="13" width="20" height="15" rx="2" fill={W} {...st} /><circle cx="41" cy="36" r="3" fill={Y} {...st} /><path d="M8 58h48" {...st} /></>,
  kerchief: <><path d="M8 18h48L32 54z" fill={R} {...st} /><circle cx="32" cy="29" r="8" fill={W} {...st} /><path d="M32 25v5l3 2" fill="none" {...st} /></>,
  pocket: <><path d="M8 18h48v10c0 16-11 26-24 26S8 44 8 28z" fill={W} {...st} /><path d="M8 26h48" {...st} /><path d="M32 6l2 5 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1z" fill={Y} {...st} strokeWidth={2} /></>,
  bread: <><path d="M12 26c-5-14 45-14 40 0v28H12z" fill={Y} {...st} /><path d="M22 32h20M22 40h20M22 48h12" {...st} /></>,
  robot: <><rect x="12" y="20" width="40" height="30" rx="9" fill={B} {...st} /><circle cx="24" cy="34" r="4" fill={W} {...st} /><circle cx="40" cy="34" r="4" fill={W} {...st} /><path d="M32 20v-8M26 44h12" {...st} /><circle cx="32" cy="9" r="4" fill={R} {...st} /></>,
  camera: <><rect x="6" y="18" width="52" height="34" rx="7" fill={P} {...st} /><path d="M22 18l4-8h12l4 8" fill={P} {...st} /><circle cx="32" cy="35" r="10" fill={W} {...st} /><circle cx="32" cy="35" r="4" fill={B} /></>,
  team: <><circle cx="32" cy="20" r="9" fill={B} {...st} /><circle cx="14" cy="32" r="7" fill={Y} {...st} /><circle cx="50" cy="32" r="7" fill={Y} {...st} /><path d="M18 56c0-30 28-30 28 0z" fill={B} {...st} /><path d="M5 56c0-14 9-16 14-12M59 56c0-14-9-16-14-12" fill="none" {...st} /></>,
  wrench: <path d="M50 12l-9 9-6-1-1-6 9-9c-10-3-20 6-17 16L8 40c-6 7 6 19 13 13l19-19c10 3 18-8 10-22z" fill={Y} {...st} />,
  clock: <><circle cx="32" cy="34" r="22" fill={W} {...st} /><path d="M32 20v14l9 6" fill="none" {...st} /><path d="M32 12V5M25 5h14" {...st} /><circle cx="32" cy="34" r="2.5" fill={R} /></>,
  propeller: <><path d="M32 30v16" {...st} /><ellipse cx="17" cy="22" rx="14" ry="6" fill={Y} {...st} /><ellipse cx="47" cy="22" rx="14" ry="6" fill={Y} {...st} /><circle cx="32" cy="22" r="5" fill={R} {...st} /><path d="M18 54c0-12 28-12 28 0z" fill={B} {...st} /></>,
  bell: <><path d="M12 46c6-6 4-14 5-20 3-20 27-20 30 0 1 6-1 14 5 20z" fill={Y} {...st} /><path d="M14 36h36" {...st} /><circle cx="32" cy="52" r="6" fill={R} {...st} /></>,
  dorayaki: <><path d="M6 32c0-26 52-26 52 0z" fill="#C97B3A" {...st} /><path d="M6 36c0 24 52 24 52 0z" fill="#C97B3A" {...st} /><rect x="4" y="30" width="56" height="8" rx="4" fill="#7A3B24" {...st} /></>,
  mountain: <><path d="M4 56l20-38 10 17 6-9 20 30z" fill={B} {...st} /><path d="M17 31l7-13 7 12-5 4-4-4z" fill={W} {...st} /><circle cx="50" cy="13" r="6" fill={Y} {...st} /></>,
  arm: <path d="M12 52V30l10-18 8 5-6 14c8-8 28-6 28 8 0 9-8 13-18 13z" fill={P} {...st} />,
  chat: <><path d="M8 12h48v32H30L18 56V44H8z" fill={B} {...st} /><circle cx="22" cy="28" r="3" fill={W} /><circle cx="32" cy="28" r="3" fill={W} /><circle cx="42" cy="28" r="3" fill={W} /></>,
  star: <path d="M32 5l8 18 19 2-14 13 4 19-17-10-17 10 4-19L5 25l19-2z" fill={Y} {...st} />,
};
export const GADGETS = Object.keys(ICONS);
export function Icon({ name, size = 40, className, title }: { name: string; size?: number; className?: string; title?: string }) {
  const art = ICONS[name] ?? ICONS.star;
  // The image renderer behind cards and certificates refuses fragments inside an svg, so unwrap them.
  return <svg viewBox="0 0 64 64" width={size} height={size} className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>{art.props.children ? Children.toArray(art.props.children) : art}</svg>;
}
/** A friendly round robot helper made of plain shapes, used until the organisers upload their own picture. */
/** Magic Pocket's own round bell: a hanging loop, a gold body with a shine and a red clapper. */
export function PocketBell({ size = 40, className }: { size?: number; className?: string }) {
  return <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" className={className}>
    <circle cx="32" cy="8" r="5" fill="none" {...st} />
    <circle cx="32" cy="35" r="22" fill={Y} {...st} />
    <path d="M17 26a17 17 0 0 1 12-9" fill="none" stroke={W} strokeWidth="4" strokeLinecap="round" opacity=".8" />
    <circle cx="32" cy="57" r="4" fill={R} {...st} />
  </svg>;
}
export function HelperFace({ size = 56 }: { size?: number }) {
  return <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true"><circle cx="32" cy="32" r="28" fill={B} {...st} /><path d="M12 14L14 4l10 5M52 14L50 4l-10 5" fill={B} {...st} /><rect x="15" y="22" width="34" height="20" rx="10" fill={W} {...st} /><circle cx="25" cy="32" r="3" fill={K} /><circle cx="39" cy="32" r="3" fill={K} /><path d="M26 49h12" {...st} /><circle cx="32" cy="58" r="4" fill={Y} {...st} /></svg>;
}
export function Avatar({ value, size = 44, name }: { value: string; size?: number; name?: string }) {
  const box = "shrink-0 overflow-hidden rounded-full border-2 border-primary bg-soft";
  return value.startsWith("file:")
    ? <img src={`/api/files/${value.slice(5)}`} alt={name ? `${name}'s photo` : ""} width={size} height={size} className={`${box} object-cover`} style={{ width: size, height: size }} />
    : <span className={`${box} inline-grid place-items-center`} style={{ width: size, height: size }}><Icon name={value.slice(7)} size={size * 0.7} /></span>;
}
export const Cakes = ({ n, size = 22 }: { n: number; size?: number }) => <span className="inline-flex items-center gap-1.5 font-heading font-bold tabular-nums"><Icon name="dorayaki" size={size} />{n.toLocaleString("en-IN")}</span>;
