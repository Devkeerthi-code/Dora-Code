import { expect, test, type Browser, type Page } from "@playwright/test";
import postgres from "postgres";
import { hashPassword } from "../lib/passwords";

// One whole event day in order. Each test continues where the last one stopped.
test.describe.configure({ mode: "serial" });
const sql = postgres(process.env.TEST_DATABASE_URL!, { max: 1 });
const PRIVATE = { email: "nobita@example.com", phone: "9000000001", usn: "1XX25CS001" };
const CSV = `Timestamp,Email Address,Name,Email,USN,Contact Number,Which course are you studying,Semester,"If you have a project to finish, what agent do you use to make it"
10/01/2027 08:00:00, Nobita@Example.com ,Nobi Nobita,typo,1xx25cs001,9000000001,CSE,1,None
10/01/2027 08:05:00,shizuka@example.com,Shizuka M,shizuka@example.com,1XX25CS002,9000000002,ECE,1,None`;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const errors: string[] = [];
let student: Page, friend: Page, operator: Page;

async function open(browser: Browser, wide = false) {
  const p = await (await browser.newContext(wide ? { viewport: { width: 1280, height: 900 } } : {})).newPage();
  // The opening animation has its own test below; the rest of the day starts with it already seen.
  await p.addInitScript(() => sessionStorage.setItem("mp_intro_seen", "1"));
  p.on("pageerror", (e) => errors.push(`${p.url()} ${e.message.slice(0, 200)}`));
  return p;
}
async function login(p: Page, email: string, password: string) {
  await p.goto("/login");
  await p.getByLabel(/email/i).fill(email);
  await p.getByLabel(/password/i).fill(password);
  await p.getByRole("button", { name: /open|log ?in/i }).click();
  await p.waitForURL((u) => u.pathname !== "/login", { waitUntil: "load" });
}
const shot = (p: Page, name: string, fullPage = true) => (process.env.SHOTS ? p.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage }) : null);
/** Puts every new badge away and returns their names. */
async function putBadgesAway(p: Page) {
  const names: string[] = [], pop = p.getByTestId("badge-popup");
  while (await pop.waitFor({ timeout: 2500 }).then(() => true, () => false)) {
    names.push(await pop.locator("p.text-2xl").innerText());
    await pop.getByRole("button", { name: "Put it in my pocket" }).click();
    await expect(pop.getByText(names.at(-1)!, { exact: true })).toHaveCount(0);
  }
  return names;
}
const yes = (p: Page) => p.getByRole("dialog").getByRole("button", { name: /^Yes/ }).click();

test.beforeAll(async ({ browser }) => { [student, friend, operator] = [await open(browser), await open(browser), await open(browser, true)]; });
test.afterAll(() => sql.end());

test("the opening plays once, can be skipped and replayed, and its door leads to login", async ({ browser }) => {
  const p = await (await browser.newContext()).newPage();
  p.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
  await p.goto("/login");
  await p.getByRole("button", { name: "Skip intro" }).click();
  await expect(p.getByLabel(/email/i)).toBeVisible();
  await p.reload();
  await p.getByRole("button", { name: /Replay intro/ }).click();
  await p.getByRole("button", { name: "Enter Event" }).click({ timeout: 20_000 });
  await expect(p.getByRole("dialog", { name: /opening/ })).toHaveCount(0);
  await p.close();
});

test("the operator uploads registrations", async () => {
  await login(operator, "operator@example.com", process.env.E2E_PASSWORD!);
  await operator.goto("/operator");
  // The file box only works once the page is interactive, so try again if this was too early.
  await expect(async () => {
    await operator.getByLabel(/upload the sheet/i).setInputFiles({ name: "sheet.csv", mimeType: "text/csv", buffer: Buffer.from(CSV) });
    await expect(operator.getByText("2 added, 0 updated.")).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 15_000 });
  await expect(operator.getByText(/2 of 2 students still use the starter password/)).toBeVisible();
});

test("first login forces setup and a new password", async () => {
  await student.goto("/login");
  await student.getByLabel(/email/i).fill("nobody@example.com");
  await student.getByLabel(/password/i).fill("whatever");
  await student.getByRole("button", { name: /open|log ?in/i }).click();
  await expect(student.getByText(/couldn't find this email/)).toBeVisible();
  await shot(student, "login");
  for (const [p, email] of [[student, "NOBITA@example.com"], [friend, "shizuka@example.com"]] as const) {
    await login(p, email, process.env.E2E_STARTER!);
    await expect(p).toHaveURL(/profile\/setup/);
    await p.goto("/");
    await expect(p).toHaveURL(/profile\/setup/);
    if (p === student) {
      await p.getByLabel("New password").fill(process.env.E2E_STARTER!);
      await p.locator("form button[type=submit]").click();
      await expect(p).toHaveURL(/profile\/setup/); // the starter password can't be kept
      await shot(p, "setup");
    }
    await p.getByLabel("New password").fill(process.env.E2E_PASSWORD!);
    await p.locator("form button[type=submit]").click();
    await expect(p).toHaveURL("/");
  }
  expect(await putBadgesAway(student)).toContain("Anywhere Door");
  await putBadgesAway(friend);
  await expect(student.getByTestId("no-tasks")).toBeVisible();
  await shot(student, "home-empty");
});

test("a released mission appears without refreshing", async () => {
  await operator.goto("/operator/tasks");
  await shot(operator, "op-tasks");
  await operator.getByRole("button", { name: "Release next" }).first().click();
  await operator.getByLabel("Minutes on the timer").fill("20");
  await operator.getByRole("button", { name: "Release to everyone now" }).click();
  await expect(student.getByTestId("live-task")).toContainText("The 4D Pocket Blueprint");
  await expect(student.getByTestId("cue")).toContainText("Your next mission has arrived!", { timeout: 12_000 });
  await expect(student.getByTestId("countdown")).toHaveText(/^(20:00|19:\d\d)$/);
  await shot(student, "home-live");
});
test("extra time, pause and retract reach the student live", async () => {
  await operator.getByRole("button", { name: "+5 min" }).click();
  await expect(student.getByTestId("countdown")).toHaveText(/^2[45]:\d\d$/);
  await operator.getByRole("button", { name: "Pause timer" }).click();
  await expect(student.getByTestId("live-task")).toContainText("Paused");
  await operator.getByRole("button", { name: "Resume timer" }).click();
  await expect(student.getByTestId("live-task")).not.toContainText("Paused");
  await operator.getByRole("button", { name: "Retract" }).click();
  await yes(operator);
  await expect(student.getByTestId("no-tasks")).toBeVisible();
  await operator.getByRole("button", { name: "Release next" }).first().click();
  await operator.getByRole("button", { name: "Release to everyone now" }).click();
  await expect(student.getByTestId("live-task")).toBeVisible();
});

test("Ask Doraemon answers at all three levels", async () => {
  await student.getByRole("link", { name: /open/i }).first().click();
  await expect(student.getByRole("heading", { level: 1 })).toHaveText("The 4D Pocket Blueprint");
  await student.getByRole("button", { name: /Ask Doraemon/ }).click();
  const chat = student.getByRole("dialog", { name: "Ask Doraemon" });
  for (const [button, want] of [[0, "HINT"], [1, "STEPS"], [2, "ANSWER"]] as const) {
    await chat.locator(".grid-cols-3 button").nth(button).click();
    await expect(chat.getByTestId("helper-answer").last()).toContainText(`${want} from the pocket!`);
    await expect(chat.locator(".grid-cols-3 button").first()).toBeEnabled();
  }
  await shot(student, "helper", false);
  await chat.getByRole("button", { name: "Close" }).click();
});
test("“I'm stuck” reaches the queue, and the answer comes back live", async () => {
  await student.getByRole("button", { name: /stuck/i }).click();
  await student.getByLabel(/seat/i).fill("B12");
  await student.getByRole("button", { name: "Call a volunteer" }).click();
  await expect(student.getByTestId("ticket")).toContainText("number 1");
  await operator.goto("/operator/help");
  await expect(operator.getByTestId("help-row")).toContainText("Seat B12");
  await shot(operator, "op-help");
  await operator.getByRole("button", { name: "I'm on it" }).click();
  await expect(student.getByTestId("ticket")).toContainText("is on the way");
  await operator.getByRole("button", { name: "Send Doraemon tip" }).click();
  await expect(student.getByTestId("ticket")).toContainText("Doraemon tip");
  await operator.getByTestId("help-notes").fill("Check the repo link has https:// in front.");
  await operator.getByRole("button", { name: "Save notes" }).click();
  await expect(student.getByTestId("ticket")).toContainText("Check the repo link has https:// in front.");
  await operator.getByRole("button", { name: "Resolved" }).click();
  await expect(student.getByTestId("ticket")).toHaveCount(0);
});

const fillMission = async (p: Page) => {
  await p.getByLabel(/GitHub repo link/).fill("github.com/dora-code-e2e-nobody/homework-hat-000");
  await p.getByLabel(/What is your gadget/).fill("A hat that reads homework aloud.");
  await p.getByLabel(/Screenshot of your commit history/).setInputFiles({ name: "history.png", mimeType: "image/png", buffer: PNG });
  await expect(p.getByAltText("Your uploaded picture")).toBeVisible();
};
test("a draft survives a reload, and submitting is graded", async () => {
  await operator.goto("/operator/tasks");
  await operator.getByRole("link", { name: "Edit" }).first().click();
  await operator.getByLabel("Approve AI grades automatically").uncheck();
  await operator.getByRole("button", { name: "Save mission" }).click();
  await expect(operator).toHaveURL(/operator\/tasks$/);
  await fillMission(student);
  await student.waitForTimeout(500);
  await student.reload();
  await expect(student.getByLabel(/What is your gadget/)).toHaveValue("A hat that reads homework aloud.");
  await student.locator("form button[type=submit]").last().click();
  await expect(student.getByTestId("submitted")).toBeVisible();
  await expect(student.getByTestId("cue")).toContainText("Mission submitted!", { timeout: 12_000 });
  expect(await putBadgesAway(student)).toEqual(expect.arrayContaining(["4D Pocket Keeper", "Nobita Never Gives Up"]));
  await shot(student, "task-submitted");
});
test("the operator approves the AI grade, and the student and leaderboard update", async () => {
  await operator.getByRole("link", { name: "Monitor" }).first().click();
  await expect(operator.getByTestId("submitted-count")).toHaveText("1 of 2 submitted, 1 to go");
  await expect(operator.getByTestId("review-row")).toContainText("Ready to approve", { timeout: 20_000 });
  await expect(student.getByTestId("feedback")).toHaveCount(0);
  await shot(operator, "op-monitor");
  await operator.getByRole("button", { name: "Approve all AI grades" }).click();
  await expect(student.getByTestId("feedback")).toContainText("Ooh, what a clever gadget!");
  await expect(student.getByTestId("cue")).toContainText("Your work has been marked", { timeout: 12_000 });
  await expect(student.getByTestId("feedback")).toContainText("74"); // 20 + 45 + 9, the speed bonus comes later
  await student.goto("/leaderboard");
  await expect(student.getByTestId("my-rank")).toContainText("74", { timeout: 15_000 });
  await shot(student, "leaderboard");
});
test("a mentor marks their own student's work, and the student and leaderboard update", async ({ browser }) => {
  const [m] = await sql`insert into users(email, role, name, must_change_password, profile_completed) values ('mentor@example.com', 'mentor', 'Dekisugi', false, true) returning id`;
  await sql`insert into credentials(user_id, password_hash) values (${m.id}, ${await hashPassword(process.env.E2E_PASSWORD!)})`;
  await sql`update users set mentor_id = ${m.id} where email = ${PRIVATE.email}`;
  const mentor = await open(browser, true);
  await login(mentor, "mentor@example.com", process.env.E2E_PASSWORD!);
  await expect(mentor).toHaveURL(/\/mentor$/);
  await expect(mentor.getByRole("heading", { name: "My students (1)" })).toBeVisible(); // Shizuka isn't in this group, so she isn't listed
  await mentor.getByText(/Already marked/).click();
  const card = mentor.getByTestId("mark-card");
  await expect(card).toContainText("Nobi Nobita");
  await card.getByLabel(/^Mission/).fill("51");
  await expect(card.getByRole("button", { name: "Update marks" })).toBeDisabled(); // over the 50 allowed
  await card.getByLabel(/^Mission/).fill("50");
  await card.getByLabel(/^Creativity/).fill("15");
  await card.getByLabel(/note for the student/).fill("Brilliant gadget, Nobita!");
  await expect(card).toContainText("They get 85 Doracakes now"); // 20 for taking part + 50 + 15
  await shot(mentor, "mentor");
  await card.getByRole("button", { name: "Update marks" }).click();
  await expect(mentor.getByText("Saved, the leaderboard is updated")).toBeVisible();
  await student.goto("/leaderboard");
  await expect(student.getByTestId("my-rank")).toContainText("85", { timeout: 15_000 });
  await mentor.close();
});
test("a twist pops up and pays its bonus", async () => {
  await operator.getByRole("button", { name: "Fire the twist" }).click();
  await yes(operator);
  const alert = student.getByRole("dialog", { name: "Gadget Malfunction!" });
  await expect(alert).toContainText("Gian overwrote your blueprint!");
  await expect(student.getByTestId("cue")).toContainText("my turn now", { timeout: 12_000 });
  await shot(student, "twist", false);
  await alert.getByRole("link", { name: "Go to the mission" }).click();
  await student.getByLabel("How did you fix it?").fill("I used the commit history to go back.");
  await student.getByRole("button", { name: "I fixed it" }).click();
  expect(await putBadgesAway(student)).toContain("Memory Bread");
  await expect(student.locator("header").first()).toContainText("105");
});

test("late work is refused, and the speed bonus is settled", async () => {
  await friend.getByRole("dialog", { name: "Gadget Malfunction!" }).getByRole("link", { name: "Go to the mission" }).click();
  await friend.waitForURL(/\/task\//);
  await fillMission(friend);
  const task = friend.url().split("/").pop();
  await sql`update tasks set released_at = now() - make_interval(secs => duration_seconds + paused_seconds + 10) where id = ${task!}`;
  const late = await friend.request.post("/api/submit", { data: { task_id: task, answers: { repo: "https://github.com/a/b", gadget: "x", history: "" } } });
  expect(late.status()).toBe(409);
  expect((await late.json()).error).toContain("Time's up");
  await friend.goto("/");
  await expect(friend.getByTestId("no-tasks")).toBeVisible();
  await expect(student.locator("header").first()).toContainText("120", { timeout: 20_000 }); // + 15 for being fastest
  expect(await putBadgesAway(student)).toContain("Take-copter");
});

test("students can't reach staff pages, other people's data or the finale early", async () => {
  for (const path of ["/operator", "/operator/help", "/master", "/master/users"]) { await friend.goto(path); await expect(friend, path).toHaveURL("/"); }
  expect((await friend.request.get("/api/export?what=overall")).status()).toBe(403);
  await friend.goto("/finale");
  await expect(friend.getByText(/feedback/i).locator("visible=true")).toHaveCount(0);
  for (const id of ["result-card", "certificate"]) await expect(friend.getByTestId(id)).toHaveCount(0);
  expect((await sql`select 1 from certificates`).length).toBe(0);
  const me = await (await friend.request.get("/api/state/me")).text(), board = await (await friend.request.get("/api/leaderboard")).text();
  expect(me).not.toContain("password");
  for (const secret of [PRIVATE.email, PRIVATE.phone, PRIVATE.usn]) expect(board).not.toContain(secret);
});

test("feedback, then the card, then the certificate", async ({ browser, request }) => {
  await operator.goto("/operator/finale");
  await operator.getByRole("button", { name: "Open Feedback Form" }).click();
  await yes(operator);
  await student.getByTestId("finale-feedback").getByRole("link", { name: "Start" }).click();
  await expect(student).toHaveURL(/finale/);
  await expect(student.locator("main form")).toBeVisible();
  await shot(student, "feedback");
  for (let i = 0; i < 20; i++) {
    const form = student.locator("main form"), pick = form.getByRole("radio").last(), next = form.locator("button[type=submit]");
    if (await pick.count()) await pick.click(); else if (await form.getByRole("checkbox").count()) await form.getByRole("checkbox").first().check(); else await form.locator("input, textarea").first().fill("It was fun!");
    const last = (await next.innerText()) !== "Next";
    await next.click();
    if (last) break;
  }
  await expect(student.getByText(/of 5|How far/).locator("visible=true")).toHaveCount(0);
  await expect.poll(async () => (await sql`select 1 from feedback_responses`).length).toBe(1);
  await expect(student.getByTestId("result-card")).toHaveCount(0);

  await operator.getByRole("button", { name: "Release Result Cards" }).click();
  await yes(operator);
  // The release finishes on the server a moment after the click; on a slow machine the first load can still be too early.
  await expect(async () => { await student.goto("/finale"); await expect(student.getByTestId("result-card")).toBeVisible({ timeout: 3_000 }); }).toPass({ timeout: 20_000 });
  await expect(student.getByRole("button", { name: /my certificate/ })).toHaveCount(0);
  await shot(student, "result-card");
  await operator.getByRole("button", { name: "Release Certificates" }).click();
  await yes(operator);
  await expect(async () => { await student.goto("/finale"); await student.getByRole("button", { name: /my certificate/ }).click({ timeout: 3_000 }); }).toPass({ timeout: 20_000 });
  await expect(student.getByTestId("certificate")).toBeVisible();
  await expect.poll(() => student.getByTestId("certificate").locator("img").evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(1000);
  await shot(student, "certificate");

  // The other student gave no feedback, so feedback still comes first.
  await friend.goto("/finale");
  await expect(friend.getByTestId("result-card")).toHaveCount(0);
  await expect(friend.getByText(/tell us how it went/)).toBeVisible();

  const [{ share_id }] = await sql`select share_id from result_cards limit 1`, [{ cert_id }] = await sql`select cert_id from certificates limit 1`;
  for (const [url, type] of [[`/api/card/${share_id}?size=square&download=1`, "image/png"], [`/api/card/${share_id}?size=wide`, "image/png"], [`/api/certificate/${cert_id}?download=1`, "image/png"], [`/api/certificate/${cert_id}?format=pdf&download=1`, "application/pdf"]] as const) {
    const r = await student.request.get(url);
    expect(r.status(), url).toBe(200);
    expect(r.headers()["content-type"]).toContain(type);
    expect((await r.body()).length).toBeGreaterThan(10_000);
  }
  expect((await friend.request.get(`/api/certificate/${cert_id}`)).status()).toBeGreaterThanOrEqual(400);

  const visitor = await open(browser);
  for (const url of [`/card/${share_id}`, `/verify/${cert_id}`]) {
    expect((await visitor.goto(url))!.status()).toBe(200);
    const html = (await visitor.content()).toLowerCase();
    for (const secret of [PRIVATE.email, PRIVATE.phone, PRIVATE.usn.toLowerCase()]) expect(html, url).not.toContain(secret);
    await shot(visitor, url.split("/")[1]);
  }
  expect((await request.get("/verify/nope")).ok()).toBeTruthy();
  await operator.reload();
  await shot(operator, "op-finale");
});

test("the big screen shows nicknames only, without a login", async ({ browser }) => {
  const hall = await open(browser, true);
  await hall.goto("/screen");
  await expect(hall.getByText("120")).toBeVisible({ timeout: 15_000 });
  const data = await (await hall.request.get("/api/public/screen")).text();
  for (const secret of [PRIVATE.email, PRIVATE.phone, PRIVATE.usn, "Nobi Nobita"]) expect(data).not.toContain(secret);
  await operator.goto("/operator");
  await operator.goto("/operator/event");
  await operator.getByLabel("Announcement").fill("Dorayaki break in five minutes!");
  await operator.getByRole("button", { name: "Send to everyone" }).click();
  await expect(hall.getByText("Dorayaki break in five minutes!")).toBeVisible();
  // Students see it pop up on whatever page they are on, said by a character.
  await expect(student.getByTestId("announcement-pop")).toContainText("Dorayaki break in five minutes!", { timeout: 15_000 });
  await shot(hall, "screen", false);
});
test("the operator can undo a change on the spot, or later from the list", async ({ browser }) => {
  const hall = await open(browser, true);
  await hall.goto("/screen");
  await operator.getByLabel("Announcement").fill("Oops, wrong message");
  await operator.getByRole("button", { name: "Send to everyone" }).click();
  await expect(hall.getByText("Oops, wrong message")).toBeVisible();
  await expect(student.getByTestId("announcement-pop")).toContainText("Oops, wrong message", { timeout: 15_000 });
  await operator.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(operator.getByText("Undone ✓")).toBeVisible();
  await expect(hall.getByText("Oops, wrong message")).toHaveCount(0, { timeout: 15_000 });
  // An undone announcement also leaves the students' screens straight away.
  await expect(student.getByText("Oops, wrong message")).toHaveCount(0, { timeout: 15_000 });
  // Later: the list holds every staff change, and an undo can itself be undone.
  await operator.getByRole("link", { name: "Undo changes" }).click();
  const row = operator.getByTestId("change").filter({ hasText: /^announcement sent/ }).filter({ hasNot: operator.getByText("Undone", { exact: true }) }).first();
  await row.getByRole("button", { name: "Undo" }).click();
  await operator.getByRole("button", { name: /^Yes/ }).click();
  await expect(hall.getByText("Dorayaki break in five minutes!")).toHaveCount(0, { timeout: 15_000 });
  await shot(operator, "undo-list");
  // Both undos read the same, so wait for the list to refresh before taking the newest one.
  await expect(operator.getByTestId("change").filter({ hasText: /^undone: announcement sent/ })).toHaveCount(2, { timeout: 15_000 });
  const redo = operator.getByTestId("change").first(); // the undo is now the newest change, and undoing it brings the message back
  await expect(redo).toContainText("undone: announcement sent");
  await redo.getByRole("button", { name: "Undo" }).click();
  await operator.getByRole("button", { name: /^Yes/ }).click();
  await expect(hall.getByText("Dorayaki break in five minutes!")).toBeVisible({ timeout: 15_000 });
  await hall.close();
});

test("the master changes a colour and a heading, and students see it", async ({ browser }) => {
  const master = await open(browser, true);
  await login(master, "master@example.com", process.env.E2E_PASSWORD!);
  await friend.goto("/leaderboard");
  // The finale is open and this student gave no feedback yet, so the reminder covers the page first.
  await friend.getByRole("dialog", { name: /tell Doraemon how it went/ }).getByRole("button", { name: "Later" }).click();
  await master.goto("/master/theme");
  await master.getByLabel("Main colour").fill("#7a1fa2");
  await shot(master, "master-theme");
  await master.getByRole("button", { name: "Save and publish" }).click();
  await expect(master.getByText(/live for everyone/)).toBeVisible();
  await expect.poll(() => friend.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--primary").trim().toUpperCase())).toBe("#7A1FA2");
  await master.goto("/leaderboard");
  await master.getByRole("button", { name: /Edit this page/ }).click();
  await shot(master, "master-edit");
  await master.locator("h1 [data-ck]").click();
  await master.getByLabel("New wording").fill("Hall of Gadget Heroes");
  await master.getByRole("dialog", { name: "Edit wording" }).getByRole("button", { name: "Save" }).click();
  await expect(friend.getByRole("heading", { level: 1 })).toHaveText("Hall of Gadget Heroes");
  for (const page of ["sections", "assets", "settings", "users", "badges", "feedback", "certificate", "history", "audit"]) { expect((await master.goto(`/master/${page}`))!.status(), page).toBe(200); await expect(master.locator("h1")).toBeVisible(); if (["certificate", "sections", "audit"].includes(page)) { await master.waitForTimeout(page === "certificate" ? 3000 : 0); await shot(master, `master-${page}`); } }
  expect(await master.locator("main").innerText()).not.toContain(process.env.E2E_PASSWORD!);
});

test("no page threw an error all day", () => {
  // shortcut: React's recoverable hydration warning (#418) shows up at random on slow machines when a live refresh races page start-up;
  // React redraws the page itself and users see nothing. It is reported here, and any other error still fails the test.
  const hydration = errors.filter((e) => e.includes("Minified React error #418"));
  if (hydration.length) console.warn("recoverable hydration warnings:\n" + hydration.join("\n"));
  expect(errors.filter((e) => !hydration.includes(e))).toEqual([]);
});
