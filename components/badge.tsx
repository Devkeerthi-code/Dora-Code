import { imageUrl } from "@/lib/utils";
import { Icon } from "./icons";
type B = { name: string; icon: string; image: string; variant?: string };
const RING: Record<string, string> = { gold: "#FFC93C", silver: "#B9C4CC", bronze: "#C97B3A" };
export function BadgeIcon({ badge, size = 56, locked }: { badge: B; size?: number; locked?: boolean }) {
  return <span className="inline-grid shrink-0 place-items-center rounded-full border-3 bg-card" title={locked ? undefined : badge.name} style={{ width: size, height: size, borderColor: RING[badge.variant ?? ""] ?? "var(--line, #BFDCEC)" }}>
    {locked ? <span className="font-heading text-2xl font-bold text-muted" aria-hidden="true">?</span> : badge.image ? <img src={imageUrl(badge.image)} alt="" className="size-3/4 object-contain" /> : <Icon name={badge.icon} size={size * 0.62} />}
  </span>;
}
