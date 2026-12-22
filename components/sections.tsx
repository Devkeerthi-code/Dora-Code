import { Fragment, type ReactNode } from "react";
import type { Section } from "@/lib/settings";
import { imageUrl } from "@/lib/utils";
import { Markdown } from "./markdown";
import { Card } from "./ui";
/** Draws a page from the master's ordered list of sections. */
export function Sections({ list, parts }: { list: Section[]; parts: Partial<Record<Section["type"], ReactNode>> }) {
  return <>{list.filter((s) => s.visible).map((s) => <Fragment key={s.id}>{
    s.type === "text" ? s.text && <Card><Markdown>{s.text}</Markdown></Card>
      : s.type === "image" ? s.image && <img src={imageUrl(s.image)} alt={s.alt ?? ""} className="w-full rounded-card" />
      : parts[s.type]}</Fragment>)}</>;
}
