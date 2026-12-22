"use client";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { imageUrl } from "@/lib/utils";
import { PocketBell } from "./icons";
import { useSite } from "./site";

let ac: AudioContext | undefined;
/** A short jingle: three quick strikes of a small brass bell, made from a few bright, quickly fading tones. */
export function ringBell() {
  try {
    ac ??= new AudioContext();
    const t0 = ac.currentTime;
    [0, 0.11, 0.24].forEach((delay, n) => [1760, 2637, 3951, 5274].forEach((f, k) => {
      const o = ac!.createOscillator(), g = ac!.createGain(), at = t0 + delay, peak = (0.09 - n * 0.02) / (k + 1);
      o.type = "sine"; o.frequency.value = f * (1 + (n - 1) * 0.004);
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.45 - k * 0.07);
      o.connect(g).connect(ac!.destination); o.start(at); o.stop(at + 0.5);
    }));
  } catch { /* no sound on this browser; the bell still swings */ }
}

/** The organisers' bell picture when they have uploaded one, otherwise the app's own round bell. */
export function BellArt({ size, className }: { size: number; className?: string }) {
  const src = useSite().content["img.bell"];
  return src ? <img src={imageUrl(src)} alt="" width={size} height={size} className={cn("rounded-full", className)} style={{ width: size, height: size }} /> : <PocketBell size={size} className={className} />;
}

/** The bell as a button: it jingles and swings each time it is tapped. */
export function RingBell({ size = 40, className }: { size?: number; className?: string }) {
  const [n, setN] = useState(0);
  return <button type="button" aria-label="Ring the bell" onClick={() => { ringBell(); setN((x) => x + 1); }}
    className={cn("ring-bell grid place-items-center rounded-full", className)} style={{ minWidth: 44, minHeight: 44 }}>
    {/* A new key restarts the swing on every tap. */}
    <BellArt key={n} size={size} className={n ? "bell-ring" : undefined} />
  </button>;
}

/** A red collar with the bell hanging from its middle. */
export function Collar({ className, bell = 40 }: { className?: string; bell?: number }) {
  return <div className={cn("collar", className)}><RingBell size={bell} className="collar-bell" /></div>;
}
