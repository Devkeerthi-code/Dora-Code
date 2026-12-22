"use client";
import { isValidElement, useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";

export function CopyBox({ text, label = "Copy" }: { text: string; label?: string }) {
  const [state, set] = useState(label);
  return <div className="my-3 overflow-hidden rounded-control border-2 border-line bg-soft">
    <pre className="max-h-80 overflow-auto p-3 font-mono text-sm whitespace-pre-wrap [overflow-wrap:anywhere]"><code>{text}</code></pre>
    <button type="button" className="min-h-11 w-full border-t-2 border-line bg-card font-bold text-primary" onClick={async () => { try { await navigator.clipboard.writeText(text); set("Copied ✓"); } catch { set("Press and hold the text to copy it"); } setTimeout(() => set(label), 2500); }}>{state}</button>
  </div>;
}
const plain = (n: ReactNode): string => typeof n === "string" ? n : Array.isArray(n) ? n.map(plain).join("") : isValidElement<{ children?: ReactNode }>(n) ? plain(n.props.children) : "";
export function Markdown({ children }: { children: string }) {
  return <div className="prose-mp"><ReactMarkdown disallowedElements={["img"]} components={{
    a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer noopener">{children}</a>, pre: ({ children }) => <CopyBox text={plain(children).replace(/\n$/, "")} />, h1: ({ children }) => <h2>{children}</h2>,
  }}>{children}</ReactMarkdown></div>;
}
