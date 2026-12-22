"use client";
import { useState } from "react";
import { imageUrl } from "@/lib/utils";
import { Note } from "./ui";

/** Shrinks big photos in the browser, so phone pictures upload quickly on busy Wi-Fi. */
async function compress(file: File, max: number): Promise<Blob> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error("We couldn't open that picture. Use a PNG, JPG or WebP image.");
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * scale)); c.height = Math.max(1, Math.round(bmp.height * scale));
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  // Logos and stickers keep their transparency.
  const type = file.type === "image/png" && max <= 1200 ? "image/png" : "image/jpeg";
  if (type === "image/jpeg") { const g = c.getContext("2d")!; g.globalCompositeOperation = "destination-over"; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); }
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("We couldn't prepare that picture. Try another one."))), type, 0.82));
}
export async function uploadImage(file: File, kind: "submission" | "avatar" | "asset"): Promise<string> {
  const blob = await compress(file, kind === "avatar" ? 400 : kind === "asset" ? 1200 : 1600);
  const body = new FormData();
  body.append("file", blob, file.name);
  const res = await fetch(`/api/upload?kind=${kind}`, { method: "POST", body }).catch(() => null);
  if (!res) throw new Error("The picture didn't upload. Check your internet and try again.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "The picture didn't upload. Try again.");
  return data.ref;
}
export function ImageInput({ value, onChange, kind, id, label = "Choose a picture", disabled }: { value: string; onChange: (ref: string) => void; kind: "submission" | "avatar" | "asset"; id?: string; label?: string; disabled?: boolean }) {
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});
  return <div className="grid gap-2">
    {value && <img src={imageUrl(value)} alt="Your uploaded picture" className="max-h-56 max-w-full justify-self-start rounded-control border-2 border-line object-contain" />}
    <input id={id} aria-label={id ? undefined : label} type="file" accept="image/png,image/jpeg,image/webp" disabled={disabled || state.busy} className="block w-full text-sm file:mr-3 file:min-h-11 file:rounded-control file:border-0 file:bg-primary file:px-4 file:font-bold file:text-white"
      onChange={async (e) => {
        const input = e.currentTarget, f = input.files?.[0];
        if (!f) return;
        setState({ busy: true });
        try { onChange(await uploadImage(f, kind)); setState({}); } catch (x) { setState({ error: (x as Error).message }); }
        input.value = "";
      }} />
    {state.busy && <Note>Uploading your picture…</Note>}{state.error && <Note tone="bad">{state.error}</Note>}
  </div>;
}
