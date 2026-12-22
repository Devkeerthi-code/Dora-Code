"use client";
import { useEffect, useState, type ReactNode } from "react";
import { cn, imageUrl } from "@/lib/utils";

/** A full-screen sky-blue sheet. Uploaded pictures fade behind it like pencil sketches under a blue cel, one after another. */
export function CelHero({ images, children, className = "min-h-dvh" }: { images: string[]; children: ReactNode; className?: string }) {
  const [at, setAt] = useState(0), [still, setStill] = useState(false);
  useEffect(() => {
    if (images.length < 2 || still || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setAt((i) => (i + 1) % images.length), 7000);
    return () => clearInterval(t);
  }, [images.length, still]);
  return <div className={cn("cel relative isolate overflow-hidden", className)}>
    {images.map((ref, i) => <img key={ref} src={imageUrl(ref)} alt="" aria-hidden className={cn("cel-art absolute inset-0 -z-10 h-full w-full object-cover transition-opacity duration-1000", i === at ? "opacity-60" : "opacity-0")} />)}
    {images.length > 1 && <nav aria-label="Background pictures" className="flex items-center justify-center gap-4 pt-5">{images.map((ref, i) =>
      <button key={ref} type="button" aria-label={`Show picture ${i + 1}`} aria-current={i === at || undefined} onClick={() => { setAt(i); setStill(true); }}
        className="grid h-11 place-items-center px-1"><span className={cn("block h-2.5 rounded-full bg-white transition-[width] duration-300", i === at ? "w-24 sm:w-36" : "w-2.5")} /></button>)}</nav>}
    {children}
  </div>;
}
