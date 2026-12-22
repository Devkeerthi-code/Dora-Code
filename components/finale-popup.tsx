"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { finaleAccess } from "@/lib/finale";
import { HelperFace } from "./icons";
import { useLive } from "./live";
import { Slot, T, useSite } from "./site";
import { Button, buttonVariants, Dialog } from "./ui";

export function useFinale() {
  const { me, event } = useLive(), { toggles } = useSite().settings;
  return finaleAccess({ finale: event.finale, feedbackRequired: toggles.feedback_required, gaveFeedback: me.gave_feedback, unlocks: me.unlocks });
}
/** Opens by itself whenever the operator presses the next finale button. */
export function FinalePopup() {
  const a = useFinale(), path = usePathname(), step = a.certificate ? "certificate" : a.card ? "card" : a.feedback ? "feedback" : null;
  const [closed, setClosed] = useState<string | null>("loading");
  useEffect(() => setClosed(sessionStorage.getItem("mp_finale")), []);
  if (!step) return null;
  const close = () => { sessionStorage.setItem("mp_finale", step); setClosed(step); };
  const text = { feedback: "It only takes a minute.", card: "Your result card is ready to share!", certificate: "Your certificate is ready!" }[step];
  return <>
    {path !== "/finale" && closed !== "loading" && <Link href="/finale" className="fixed bottom-20 left-3 z-20 rounded-full border-3 border-[#0F2A3F] bg-door px-4 py-3 font-heading font-bold text-[#0F2A3F] sm:bottom-5">{step === "feedback" ? "Give feedback" : step === "card" ? "My result card" : "My certificate"}</Link>}
    {path !== "/finale" && closed !== step && closed !== "loading" && <Dialog open onOpenChange={close} title={step === "feedback" ? <T k="feedback.heading" /> : "Doraemon found something in his pocket!"}>
      <div className="grid min-h-[45dvh] place-content-center justify-items-center gap-5 text-center" data-testid={`finale-${step}`}><Slot k="img.helper_avatar" alt="" className="h-40"><HelperFace size={150} /></Slot><p className="text-xl">{text}</p>
        <Link href="/finale" onClick={close} className={buttonVariants({ size: "lg", variant: "accent" })}>{step === "feedback" ? "Start" : "Open it"}</Link><Button variant="ghost" onClick={close}>Later</Button></div></Dialog>}
  </>;
}
