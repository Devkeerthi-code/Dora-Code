import { describe, expect, it } from "vitest";
import { checkAnswers } from "@/lib/answers";
import { BADGES, earnedBadges, type BadgeFacts } from "@/lib/badges";
import { finaleAccess } from "@/lib/finale";
import { parseGrade } from "@/lib/grading-schema";
import { isPrivateAddress, pageStatus, parseRepo } from "@/lib/links";
import { hashPassword, verifyPassword } from "@/lib/passwords";
import { parseCsv, parseRegistrations, toCsv } from "@/lib/registrations";
import { bestBonus, score, speedFactor, sum } from "@/lib/scoring";
import { similarPairs } from "@/lib/similarity";
import { taskSchema } from "@/lib/task-schema";
import { canSubmit, clock, isOpen, remainingMs, timelineStatus } from "@/lib/time";
import type { TaskField } from "@/lib/types";

const HEAD = ["Timestamp", "Email Address", "Name", "Email", "USN", "Contact Number", "Which course are you studying", "Semester", "If you have a project to finish, what agent do you use to make it"];
const row = (at: string | number, email: string, name = "Nobi Nobita", usn = "1xx25cs001") => [at, email, name, "typed@example.com", usn, "9000000001", "CSE", "1", "Antigravity"];

describe("registration sheet", () => {
  it("lower-cases emails and keeps the newest registration", () => {
    const r = parseRegistrations([HEAD, row("25/12/2026 10:00:00", " Nobita@Example.com ", "New name"), row("24/12/2026 10:00:00", "nobita@example.com", "Old name"), row("25/12/2026 11:00:00", "not an email"), []]);
    expect(r).toMatchObject({ skipped: 1, duplicates: 1 });
    expect(r.registrations).toHaveLength(1);
    expect(r.registrations[0]).toMatchObject({ email: "nobita@example.com", name: "New name", usn: "1XX25CS001", typed_email: "typed@example.com" });
  });
  it("reads US-style dates and spreadsheet serial dates", () => {
    const us = parseRegistrations([HEAD, row("1/9/2027 9:00:00 PM", "a@example.com", "Late"), row("1/9/2027 9:00:00 AM", "a@example.com", "Early"), row("12/25/2026 9:00:00", "b@example.com")]);
    expect(us.registrations[0].name).toBe("Late");
    expect(parseRegistrations([HEAD, row(46380.5, "a@example.com", "Later"), row(46380.1, "a@example.com", "Sooner")]).registrations[0].name).toBe("Later");
  });
  it("refuses a sheet with other columns", () => expect(() => parseRegistrations([["Name", "Phone"], ["x", "y"]])).toThrow(/Timestamp/));
  it("reads quoted CSV and writes safe CSV", () => {
    expect(parseCsv('\uFEFFa,"b, ""c""\nd"\r\n1,2\r\n')).toEqual([["a", 'b, "c"\nd'], ["1", "2"]]);
    expect(toCsv([["=1+1", -5, 'say "hi"']])).toBe('\uFEFF\'=1+1,-5,"say ""hi"""');
  });
});

const weights = { participation: 20, mission: 50, creativity: 15, speed: 15 };
const points = (p: Partial<Parameters<typeof score>[0]>) => score({ max: 200, weights, floorPercent: 60, attempt: 1, creativity: 1, speedRank: 0, validCount: 100, ...p });
describe("scoring", () => {
  it("gives a perfect first submission exactly the maximum", () => expect(sum(points({}))).toBe(200));
  it("gives any genuine try at least 60%", () => {
    for (const attempt of [0.3, 0.4, 0.55]) for (const max of [100, 199, 333]) expect(sum(points({ max, attempt, creativity: 0, speedRank: null }))).toBeGreaterThanOrEqual(max * 0.6);
  });
  it("gives empty work participation only, and no speed bonus", () => expect(points({ attempt: 0.1, creativity: 0 })).toMatchObject({ participation: 40, mission: 10, speed: 0, floor: 0 }));
  it("never passes the maximum, whatever the rounding", () => {
    for (let max = 1; max < 400; max += 7) for (const attempt of [0, 0.31, 0.77, 1]) { const s = sum(points({ max, attempt })); expect(s).toBeLessThanOrEqual(max); expect(Number.isInteger(s)).toBe(true); }
  });
  it("fades speed to zero at the halfway point", () => { expect([speedFactor(0, 100), speedFactor(25, 100), speedFactor(50, 100), speedFactor(99, 100), speedFactor(null, 100)]).toEqual([1, 0.5, 0, 0, 0]); });
  it("lets an operator set the exact score", () => expect(sum(points({ override: 77 }))).toBe(77));
  it("adds best-answer bonuses", () => expect([bestBonus(1, 200), bestBonus(2, 200), bestBonus(3, 200)]).toEqual([30, 20, 10]));
});

describe("timer", () => {
  const start = Date.parse("2027-01-10T04:00:00Z"), t = { status: "live" as const, released_at: new Date(start), duration_seconds: 600, paused_at: null, paused_seconds: 0 };
  it("closes on time, and forgives five seconds", () => {
    expect(isOpen(t, start + 599_000)).toBe(true);
    expect(isOpen(t, start + 600_000)).toBe(false);
    expect(canSubmit(t, start + 604_000)).toBe(true);
    expect(canSubmit(t, start + 605_000)).toBe(false);
  });
  it("stands still while paused, and gives the time back", () => {
    expect(remainingMs({ ...t, paused_at: new Date(start + 100_000) }, start + 9_000_000)).toBe(500_000);
    expect(remainingMs({ ...t, paused_seconds: 60 }, start + 600_000)).toBe(60_000);
  });
  it("takes nothing when retracted or closed", () => { expect(canSubmit({ ...t, status: "retracted" as never }, start)).toBe(false); expect(canSubmit({ ...t, status: "closed" as never }, start)).toBe(false); });
  it("prints a clock", () => expect([clock(61_000), clock(3_661_000), clock(-5)]).toEqual(["01:01", "1:01:01", "00:00"]));
  it("follows the clock on the timeline unless overridden", () => {
    const i = { starts_at: new Date(start), ends_at: new Date(start + 1000), status_override: null };
    expect([timelineStatus(i, start - 1), timelineStatus(i, start), timelineStatus(i, start + 1000), timelineStatus({ ...i, status_override: "done" }, start)]).toEqual(["upcoming", "live", "done", "done"]);
  });
});

describe("AI grade", () => {
  const good = { attempt: 0.9, creativity: 0.4, checklist: [{ item: "Repo", met: true }], feedback_for_student: "Lovely!", notes_for_operator: "", flags: [] };
  it("accepts good JSON and keeps numbers in range", () => { expect(parseGrade(JSON.stringify(good))).toEqual(good); expect(parseGrade(JSON.stringify({ ...good, attempt: 7, creativity: -1 }))).toMatchObject({ attempt: 1, creativity: 0 }); });
  it("rejects anything else", () => { for (const bad of ["", "Sure! {", "{}", JSON.stringify({ ...good, attempt: "high" }), JSON.stringify({ ...good, feedback_for_student: "" })]) expect(parseGrade(bad)).toBeNull(); });
});

describe("badges", () => {
  const none: BadgeFacts = { setupDone: false, setupBeforeStart: false, submitted: [], twistsDone: [], themesDrawn: [], liveUrlOk: false, topThreeSpeed: false, bestRank: null, total: 0, helpedThenSubmitted: false, helperMissions: 0 };
  it("starts with none", () => expect(earnedBadges(none)).toEqual([]));
  it("gives each badge for its own reason", () => {
    const cases: [Partial<BadgeFacts>, string[]][] = [[{ setupDone: true }, ["anywhere-door"]], [{ setupDone: true, setupBeforeStart: true }, ["anywhere-door", "early-bird"]], [{ submitted: [1] }, ["pocket-keeper"]], [{ twistsDone: [1] }, ["memory-bread"]], [{ submitted: [3] }, []], [{ submitted: [3], themesDrawn: [3] }, ["dress-up-camera"]], [{ twistsDone: [4] }, ["repair-kit"]], [{ liveUrlOk: true }, ["time-pilot"]], [{ topThreeSpeed: true }, ["take-copter"]], [{ bestRank: 2 }, ["golden-bell"]], [{ total: 499 }, []], [{ total: 1000 }, ["dorayaki-feast", "dorayaki-mountain"]], [{ helpedThenSubmitted: true }, ["never-gives-up"]], [{ helperMissions: 3 }, ["best-friend"]]];
    for (const [facts, want] of cases) expect(earnedBadges({ ...none, ...facts })).toEqual(want);
  });
  it("fills the pocket only with all five", () => { expect(earnedBadges({ ...none, submitted: [1, 2, 3, 5] })).not.toContain("full-pocket"); expect(earnedBadges({ ...none, submitted: [5, 4, 3, 2, 1] })).toContain("full-pocket"); });
  it("has unique ids", () => expect(new Set(BADGES.map((b) => b.key)).size).toBe(BADGES.length));
});

describe("finale", () => {
  const off = { feedback_open: false, cards_released: false, certificates_released: false }, ask = (p: object) => finaleAccess({ finale: off, feedbackRequired: true, gaveFeedback: false, unlocks: [], ...p });
  it("shows nothing until the operator acts", () => expect(ask({ gaveFeedback: true })).toEqual({ feedback: false, card: false, certificate: false, waiting: false }));
  it("asks for feedback first", () => {
    const finale = { feedback_open: false, cards_released: true, certificates_released: true };
    expect(ask({ finale })).toMatchObject({ feedback: true, card: false, certificate: false, waiting: true });
    expect(ask({ finale, gaveFeedback: true })).toMatchObject({ feedback: false, card: true, certificate: true });
    expect(ask({ finale, feedbackRequired: false })).toMatchObject({ card: true, certificate: true });
  });
  it("keeps the steps separate, and unlocks single students", () => { expect(ask({ finale: { ...off, cards_released: true }, gaveFeedback: true })).toMatchObject({ card: true, certificate: false }); expect(ask({ unlocks: ["certificate"] })).toMatchObject({ card: false, certificate: true }); });
});

describe("answers", () => {
  const f = (p: Partial<TaskField>): TaskField[] => [{ id: "a", type: "short_text", label: "A", required: true, ...p }];
  it("fixes links and explains wrong ones", () => {
    expect(checkAnswers(f({ type: "url" }), { a: "demo.vercel.app" })).toMatchObject({ answers: { a: "https://demo.vercel.app" } });
    expect(checkAnswers(f({ type: "url", link: "github" }), { a: "https://example.com/x/y" })).toHaveProperty("problem");
    expect(checkAnswers(f({ type: "url" }), { a: "javascript:alert(1)" })).toHaveProperty("problem");
  });
  it("needs required fields and known options", () => { expect(checkAnswers(f({}), { a: "  " })).toHaveProperty("problem"); expect(checkAnswers(f({ type: "choice", options: ["X"] }), { a: "Y" })).toHaveProperty("problem"); expect(checkAnswers(f({ required: false }), {})).toHaveProperty("problem"); });
  it("drops fields the form doesn't have", () => expect(checkAnswers(f({}), { a: "hi", points: 999 })).toEqual({ answers: { a: "hi" }, images: [] }));
});

describe("links students send", () => {
  it("knows private addresses", () => { for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.1.1", "172.20.0.1", "100.64.0.1", "::1", "fd00::1", "::ffff:127.0.0.1", "0.0.0.0", "nonsense"]) expect(isPrivateAddress(ip), ip).toBe(true); for (const ip of ["8.8.8.8", "2606:4700::1111"]) expect(isPrivateAddress(ip), ip).toBe(false); });
  it("never opens them", async () => { for (const u of ["http://127.0.0.1:54329", "http://localhost:54329", "http://[::1]/", "http://2130706433/", "file:///etc/passwd", "http://a:b@example.com"]) expect(await pageStatus(u), u).toBeNull(); });
  it("reads repo links", () => { expect(parseRepo("https://github.com/nobi/hat.git")).toEqual({ owner: "nobi", repo: "hat" }); expect(parseRepo("github.com/nobi/hat/tree/main?x")).toEqual({ owner: "nobi", repo: "hat" }); expect(parseRepo("https://github.com/nobi")).toBeNull(); });
});

it("flags near-identical text only", () => {
  const text = "my gadget is a hat that reads homework aloud and then helps me understand every single question one small step at a time with jokes";
  expect(similarPairs([{ id: "1", text }, { id: "2", text: text.toUpperCase() + "!" }, { id: "3", text: "a totally different umbrella that grows flowers whenever it rains and sings to the birds so that nobody feels lonely on the way to school" }, { id: "4", text: "hi" }, { id: "5", text: "hi" }])).toEqual([["1", "2"]]);
});
it("hashes passwords", async () => { const h = await hashPassword("dorayaki-42"); expect(h).not.toContain("dorayaki"); expect(await verifyPassword("dorayaki-42", h)).toBe(true); expect(await verifyPassword("dorayaki-43", h)).toBe(false); });
it("checks the mission editor's form", () => {
  const t = { id: null, title: "T", mission_number: null, story: "", instructions: "", checklist: [], beginner_help: [], starter_prompt: "", fields: [{ id: "a", type: "short_text", label: "A", required: true }], image: "", has_theme_wheel: false, max_points: 100, duration_minutes: 30, weights, floor_percent: 60, auto_approve: true, rubric: "", example_answer: "", twist: { title: "", body: "", bonus_points: 0 } };
  expect(taskSchema.safeParse(t).success).toBe(true);
  expect(taskSchema.safeParse({ ...t, weights: { ...weights, speed: 20 } }).success).toBe(false);
  expect(taskSchema.safeParse({ ...t, fields: [...t.fields, ...t.fields] }).success).toBe(false);
});

it("welcome pictures accept only uploaded files, at most six", async () => {
  const { themeSchema } = await import("@/lib/settings");
  const ref = (n: number) => `file:00000000-0000-4000-8000-00000000000${n}`;
  expect(themeSchema.parse({}).hero_images).toEqual([]);
  expect(themeSchema.safeParse({ hero_images: [ref(1), ref(2)] }).success).toBe(true);
  expect(themeSchema.safeParse({ hero_images: ["https://example.com/a.png"] }).success).toBe(false);
  expect(themeSchema.safeParse({ hero_images: [1, 2, 3, 4, 5, 6, 7].map(ref) }).success).toBe(false);
});

it("each announcement is said by the same character every time, and all of them get a turn", async () => {
  const { speakerFor } = await import("@/lib/utils");
  const cast = ["file:a", "file:b", "file:c"];
  expect(speakerFor(41, cast)).toBe(speakerFor(41, cast));
  expect(new Set(Array.from({ length: 40 }, (_, i) => speakerFor(i, cast))).size).toBe(3);
  expect(speakerFor(41, [])).toBe("");
});

it("each page finds its own background, and only uploaded pictures are accepted", async () => {
  const { bgPageFor, buildSettings } = await import("@/lib/settings");
  expect(["/", "/login", "/forgot", "/task/12", "/leaderboard", "/timeline", "/screen", "/operator/event", "/master/assets", "/card/x"].map(bgPageFor))
    .toEqual(["home", "login", "login", "missions", "leaderboard", "timeline", "screen", "staff", "staff", null]);
  const ok = "file:" + "0".repeat(8) + "-0000-0000-0000-" + "0".repeat(12);
  expect(buildSettings([{ key: "theme", value: { backgrounds: { home: ok } } }]).theme.backgrounds).toEqual({ home: ok });
  expect(buildSettings([{ key: "theme", value: { backgrounds: { home: "https://example.com/x.jpg" } } }]).theme.backgrounds).toEqual({});
});

it("the WebSocket route to the database is used only when switched on, and drops direct-connection TLS settings", async () => {
  const { connection } = await import("@/lib/db-connect");
  const url = "postgres://u:p@ep-x-pooler.example.tech/db?sslmode=require&channel_binding=require";
  const before = process.env.DATABASE_TRANSPORT;
  try {
    process.env.DATABASE_TRANSPORT = "";
    expect(connection(url)).toEqual({ url, options: {} });
    process.env.DATABASE_TRANSPORT = "websocket";
    const ws = connection(url);
    expect(ws.url).toBe("postgres://u:p@ep-x-pooler.example.tech/db");
    expect(ws.options.ssl).toBe(false);
    expect(typeof ws.options.socket).toBe("function");
  } finally { process.env.DATABASE_TRANSPORT = before; }
});
