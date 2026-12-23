"use client";
import { useState } from "react";
import { Button, Card } from "../ui";
import { Stage } from "./intro";
import { cue, Popups, type CueName } from "./popups";

const BUTTONS: [string, CueName][] = [["Greeting", "welcome"], ["New mission", "mission"], ["Mission start", "start"], ["Submitted", "submitted"], ["Task complete", "approved"], ["Doracake reward", "reward"], ["Surprise challenge", "surprise"], ["Leaderboard", "rank"], ["Encouragement", "encourage"], ["Welcome guide", "guide"], ["Session begins", "session"], ["Badge unlocked", "badge"], ["Announcement", "announcement"], ["Theme unlocked", "theme"], ["Help requested", "help"], ["Help resolved", "helped"], ["Checked in", "checkin"], ["Mission closed", "closed"], ["Finale", "finale"]];
export function Preview() {
  const [intro, setIntro] = useState(false);
  return <main className="mx-auto grid max-w-2xl gap-5 px-3 py-8">
    <h1 className="text-center text-3xl">Animation preview</h1>
    <p className="text-center">Made-up events only. Nothing is saved or sent.</p>
    <Card className="grid gap-3"><h2 className="text-xl">Opening</h2><p>Japanese neighbourhood, Doraemon, Gian, Dorami, the door and the Dora-Code title.</p><Button size="lg" onClick={() => setIntro(true)}>Play the opening</Button><a className="font-bold underline" href="/anim/index.html">Open the complete offline demo dashboard</a></Card>
    <Card className="grid gap-3"><h2 className="text-xl">Character pop-ups</h2><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{BUTTONS.map(([label, name]) => <Button key={name} variant="outline" onClick={() => cue(name)}>{label}</Button>)}</div></Card>
    {intro && <Stage onDone={() => setIntro(false)} />}<Popups />
  </main>;
}
