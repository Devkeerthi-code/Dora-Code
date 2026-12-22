"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { saveContent } from "@/actions/site";
import type { Content, ContentKey } from "@/lib/content";
import type { Settings } from "@/lib/settings";
import { cn, imageUrl } from "@/lib/utils";
import { uploadImage } from "./upload";
import { Button, Note } from "./ui";

type Ctx = { content: Content; settings: Settings; editing: boolean; pick: (k: ContentKey, el: HTMLElement, image: boolean) => void };
const SiteContext = createContext<Ctx | null>(null);
export const useSite = () => useContext(SiteContext)!;
/** The words for one key, for placeholders and labels. */
export const useText = () => { const { content } = useSite(); return (k: ContentKey) => content[k]; };

/** One piece of editable wording. In Edit mode the master clicks it to change it in place. */
export function T({ k, className }: { k: ContentKey; className?: string }) {
  const { content, editing, pick } = useSite();
  if (!editing) return className ? <span className={className}>{content[k]}</span> : <>{content[k]}</>;
  return <span data-ck={k} className={className} onClick={(e) => { e.preventDefault(); e.stopPropagation(); pick(k, e.currentTarget, false); }}>{content[k] || "(empty)"}</span>;
}
/** One replaceable image, with a neutral placeholder until the organisers upload their own. */
export function Slot({ k, alt, className, children }: { k: ContentKey; alt: string; className?: string; children?: ReactNode }) {
  const { content, editing, pick } = useSite();
  const inner = content[k] ? <img src={imageUrl(content[k])} alt={alt} className={cn("object-contain", className)} /> : children;
  if (!editing) return <>{inner}</>;
  return <span data-ck-img={k} className="inline-block" title="Click to replace this image" onClick={(e) => { e.preventDefault(); e.stopPropagation(); pick(k, e.currentTarget, true); }}>{inner ?? <span className="text-sm">+ image</span>}</span>;
}

export function SiteProvider({ content, settings, isMaster, children }: { content: Content; settings: Settings; isMaster: boolean; children: ReactNode }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState<{ k: ContentKey; image: boolean; rect: DOMRect } | null>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { if (isMaster && sessionStorage.getItem("mp_edit")) setEditing(true); }, [isMaster]);
  const toggle = () => { sessionStorage[editing ? "removeItem" : "setItem"]("mp_edit", "1"); setEditing(!editing); setOpen(null); };
  const save = async (v: string) => {
    const r = await saveContent({ key: open!.k, value: v });
    if (!r.ok) return setError(r.error);
    setOpen(null); router.refresh();
  };
  const upload = async (f?: File) => { if (f) try { await save(await uploadImage(f, "asset")); } catch (e) { setError((e as Error).message); } };
  return <SiteContext.Provider value={{ content, settings, editing, pick: (k, el, image) => { setValue(content[k]); setError(""); setOpen({ k, image, rect: el.getBoundingClientRect() }); } }}>
    <div data-editing={editing || undefined} className="contents">{children}</div>
    {isMaster && <Button variant={editing ? "accent" : "bell"} size="sm" className="fixed left-3 bottom-20 z-30 sm:bottom-4" onClick={toggle}>{editing ? "Finish editing" : "Edit this page"}</Button>}
    {open && <div role="dialog" aria-label="Edit wording" className="fixed z-50 grid w-80 max-w-[calc(100vw-16px)] gap-2 rounded-card border-3 border-accent bg-card p-3"
      style={{ top: Math.max(8, Math.min(open.rect.top, innerHeight - 230)), left: Math.max(8, Math.min(open.rect.left, innerWidth - 336)) }}>
      {open.image
        ? <label className="grid gap-2 font-bold">Choose a new image<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => upload(e.target.files?.[0])} /></label>
        : <textarea autoFocus aria-label="New wording" rows={3} className="w-full rounded-control border-2 border-line p-2" value={value} onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") setOpen(null); if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); save(value); } }} />}
      {error && <Note tone="bad">{error}</Note>}
      <div className="flex flex-wrap gap-2">{!open.image && <Button size="sm" onClick={() => save(value)}>Save</Button>}
        <Button size="sm" variant="outline" onClick={() => save("")}>{open.image ? "Remove image" : "Use original"}</Button><Button size="sm" variant="ghost" onClick={() => setOpen(null)}>Cancel</Button></div>
    </div>}
  </SiteContext.Provider>;
}
