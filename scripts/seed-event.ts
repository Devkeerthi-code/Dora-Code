import postgres from "postgres";
import { BADGES } from "../lib/badges";
import type { TaskField } from "../lib/types";

// Adds the five booklet missions, the final Gadget Submission, badges and a sample timeline. Skips anything that is already there.
const sql = postgres(process.env.DATABASE_URL!, { prepare: false, max: 1 });

type Mission = {
  title: string; max: number; minutes: number; wheel?: boolean; story: string; instructions: string; checklist: string[]; help: string[]; starter: string; fields: TaskField[]; rubric: string; example: string;
  twist?: { title: string; body: string; bonus: number };
};
const repo: TaskField = { id: "repo", type: "url", link: "github", label: "Your GitHub repo link", help: "Open your project on github.com and copy the address. Make sure it's set to Public.", required: true };

const missions: Mission[] = [
  {
    title: "The 4D Pocket Blueprint", max: 100, minutes: 40,
    story: "Every gadget in the 4D Pocket starts as a blueprint. Today you're the inventor! Give your gadget a safe home where no idea ever gets lost.",
    instructions: "You'll make a project home on **GitHub**. Think of it as a notebook that remembers every change you make. Each change you save is called a **commit**, like a save point in a game.\n\n1. Create a repo (your project's home) named after your gadget.\n2. Add a README, the page that tells people about it. Write the gadget's name, the problem it solves, how it solves it, its key features, and your name.\n3. Save it with the message `Initial gadget blueprint`.\n4. Make a branch called `gadget-upgrade`. A branch is a safe copy where you can try things.\n5. Change something there, commit it, then merge it back into `main`.",
    checklist: ["I made a GitHub repo named after my gadget", "My README has the name, problem, solution, key features and my name", "My first commit says “Initial gadget blueprint”", "I made a branch called gadget-upgrade and changed something", "I merged gadget-upgrade back into main"],
    help: ["Go to github.com, sign in, tap the + at the top right, then “New repository”. Tick “Add a README file” and choose Public.", "Open README.md, tap the pencil to edit, write about your gadget, then tap “Commit changes”.", "Tap the branch menu that says “main”, type gadget-upgrade and create it. Edit the README there, commit, then tap “Compare & pull request” and “Merge”."],
    starter: "I'm inventing a make-believe gadget called [your gadget name]. It helps people who [the problem]. Write a short, friendly README for my GitHub project with these headings: Name, Problem, Solution, Key features (4 bullet points), Made by [your name]. Keep the words simple.",
    fields: [repo, { id: "gadget", type: "short_text", label: "What is your gadget?", help: "One sentence is perfect.", required: true }, { id: "history", type: "image", label: "Screenshot of your commit history", help: "On your repo page, tap the clock icon with the number of commits.", required: true }],
    rubric: "Does the repo exist with a README about a gadget? Is there more than one commit, and any sign of a second branch or a merge? A branch deleted after merging is normal and counts as done.",
    example: "A repo called homework-helper-hat, a five-line README, two commits, and a gadget-upgrade branch merged on the GitHub website.",
    twist: { title: "Gian overwrote your blueprint!", body: "Gian grabbed your laptop and replaced your gadget's description with “GIAN IS THE BEST”.\n\n1. Pretend to be Gian: change your README description and commit it.\n2. Now save the day: open the commit history, find the version before Gian, and bring your description back.", bonus: 20 },
  },
  {
    title: "The AI Invention Machine", max: 200, minutes: 60,
    story: "Doraemon lends you a machine that builds whatever you describe. The better you describe it, the better it builds!",
    instructions: "You'll build a small app for your gadget with an AI coding tool, **Antigravity**. You describe, it builds.\n\n1. Write a short **product brief**: who it's for, what it does, and what's on the screen.\n2. Turn the brief into a prompt. Describe the layout, the features, and what happens when someone taps a button.\n3. Get at least **2 features** working.\n4. Run the app and try it. If something breaks, paste the error back to the AI and ask for a fix.\n5. Keep your files tidy and push them to GitHub.",
    checklist: ["I wrote a short product brief", "I prompted the AI with the layout, features and behaviour", "At least 2 features work", "I ran the app, tested it and fixed problems with the AI's help", "My files are on GitHub"],
    help: ["Open Antigravity, choose “Open Folder” and pick your project folder.", "Paste the starter prompt in the chat box, fill in the blanks, and press Enter. Say yes when it asks to create files.", "Ask it “How do I run this?” and follow the steps. Take a screenshot when it works."],
    starter: "Build a simple web app for my gadget, [name]. It helps [who] to [do what].\nThe screen should have: a title at the top, [part 1], and [part 2].\nFeatures: 1) [first thing it does]. 2) [second thing it does].\nWhen someone taps [button], it should [what happens].\nUse plain HTML, CSS and JavaScript in separate files, make it work on a phone, and tell me step by step how to run it.",
    fields: [{ id: "brief", type: "long_text", label: "Your product brief", help: "Who is it for? What does it do? What's on the screen?", required: true }, { id: "prompt", type: "long_text", label: "The prompt you gave the AI", help: "Paste it exactly as you wrote it. Spelling doesn't matter!", required: true }, { id: "screenshot", type: "image", label: "Screenshot of your app running", required: true }, repo],
    rubric: "Is there a brief, a prompt that describes the app in any words, and a picture of something running? Two small features such as adding and deleting an item are plenty.",
    example: "A to-do app for a memory gadget: one box, an add button and a delete button, built by the AI in one file from a four-line prompt.",
    twist: { title: "New orders from the 22nd century!", body: "Your customer wants one more thing. Add **one** of these to your app: a history screen, a reset button, or a layout that looks good on a phone. Then tell us which one you added and what you asked the AI.", bonus: 30 },
  },
  {
    title: "The Anywhere Door Makeover", max: 200, minutes: 50, wheel: true,
    story: "A door can lead anywhere, but only if people know which handle to turn. Let's make your gadget so clear that anybody can use it.",
    instructions: "You'll design your gadget's look with **Lovable**, a tool that turns descriptions into real screens. First, **spin the wheel** on this page to get your own theme.\n\n1. Make a landing page that explains your gadget in **one sentence**.\n2. Design the main screen. Keep it easy to read, with the same colours and buttons everywhere.\n3. Make the most important button impossible to miss.\n4. Show what happens when the screen is empty, loading, finished, or when something fails.\n5. Check it on a phone.",
    checklist: ["I spun the wheel and used my theme", "My landing page explains the gadget in one sentence", "The main screen is easy to read and looks consistent", "The most important button is obvious", "I designed empty, loading, success and error states", "I checked it on a phone"],
    help: ["Spin the wheel on this page and remember your theme.", "Go to lovable.dev, sign in, paste the starter prompt and fill in the blanks.", "Tap the phone icon in the preview to see it at phone size. Take a before and an after screenshot."],
    starter: "Design a landing page and a main screen for my gadget app, [name]. In one sentence, it [what it does].\nUse a [your wheel theme] style everywhere: colours, fonts and buttons.\nMake one big main button that says [action].\nAlso show: an empty screen with a friendly message, a loading state, a success message, and an error message that says what to do next.\nMake it look great on a phone.",
    fields: [{ id: "link", type: "url", link: "any", label: "Link to your design or app", required: true }, { id: "before", type: "image", label: "Before screenshot", required: true }, { id: "after", type: "image", label: "After screenshot", required: true }, { id: "theme", type: "choice", label: "Which theme did you get?", options: ["Neon Future", "Y2K Tech", "Minimalist", "Retro-Futuristic", "Galactic Blue"], required: true }],
    rubric: "Compare the after picture with the theme from the wheel in the evidence. Any visible effort toward that theme counts. Look for a clear sentence about the gadget and an obvious main button.",
    example: "A dark page with bright pink and green text for Neon Future, one line about the gadget, and a big “Open the door” button.",
    twist: { title: "The door is stuck on one style!", body: "The Dress-Up Camera jammed, and now every screen must match the theme you spun. Find **one** thing that still looks out of place, such as a button, font or colour, and restyle it. Tell us what you changed.", bonus: 30 },
  },
  {
    title: "The Mini-Dora Army", max: 250, minutes: 60,
    story: "One Doraemon is great. A whole team of Mini-Doras is unstoppable! Your job is to be their commander.",
    instructions: "Big jobs are easier when you split them up. You'll give different jobs to different AI **agents** (helpers that each focus on one thing).\n\n1. Write a **task plan**: what needs doing, and who does it.\n2. Give one job to a **Frontend agent** (how it looks), one to a **Testing agent** (finds problems) and one to a **Documentation agent** (writes the README).\n3. Read what each one made. Add only the changes you've tested.\n\nNo sub-agents in your tool? Open three separate chats and give each a different prompt. That counts just the same!",
    checklist: ["I wrote a task plan", "I gave a job to a Frontend agent", "I gave a job to a Testing agent", "I gave a job to a Documentation agent", "I tested the changes before adding them"],
    help: ["Write three lines: what the Frontend, Testing and Documentation helpers should each do.", "Open a new chat for each helper and paste its prompt.", "Try the app after each change. If it still works, commit it to GitHub."],
    starter: "You are my Testing agent. Your only job is to test my app, and not to add features.\nHere is what the app should do: [2 or 3 lines].\nTry each feature, including empty boxes and very long text. List every problem you find in simple words, how to see it for myself, and which file causes it. Don't change any code yet.",
    fields: [{ id: "plan", type: "long_text", label: "Your task plan", required: true }, { id: "prompts", type: "long_text", label: "The prompts you gave each agent", help: "Paste all three, one after another.", required: true }, { id: "bug", type: "long_text", label: "One bug you found, and how you fixed it", help: "Tiny bugs count!", required: true }, repo],
    rubric: "Is the work split into separate jobs with separate prompts? Separate chats are as good as real sub-agents. A small bug, or an honest “I found nothing after trying these things”, is fine.",
    example: "Three short prompts for look, testing and README, and a bug where an empty box added a blank item, fixed by asking the AI to check for empty text.",
    twist: { title: "A Mini-Dora broke something!", body: "Your Testing agent says one feature stopped working.\n\n1. Make the problem happen again so you can see it.\n2. Find which change caused it.\n3. Fix it, then check that it's really fixed.\n\nCan't find a broken feature? Break one on purpose, then repair it. Tell us what broke and how you fixed it.", bonus: 40 },
  },
  {
    title: "The Time Machine Launch", max: 300, minutes: 50,
    story: "Your gadget has lived on your laptop long enough. Step into the Time Machine and launch it for the whole world!",
    instructions: "**Deploying** means putting your app online so that anyone with the link can use it.\n\n1. Push your newest code to GitHub.\n2. Deploy it with Vercel, Netlify or Render.\n3. If your app uses a secret key, put it in the site's **environment variables** settings, never in your code. No keys? Skip this step.\n4. Open your public link on a phone.\n5. Test it. If something breaks, fix it and deploy again.",
    checklist: ["My latest code is on GitHub", "My app is deployed on Vercel, Netlify or Render", "There are no secret keys in my code", "I opened the public link on a phone", "I tested it and fixed what I could"],
    help: ["Go to vercel.com and choose “Continue with GitHub”.", "Tap “Add New”, then “Project”, pick your repo, and tap “Deploy”.", "When it finishes, tap “Visit” and open the same address on your phone. If it asks for a Vercel login, turn off “Deployment Protection” in the project's settings."],
    starter: "I want to put my app online with Vercel. My code is in this GitHub repo: [link].\nCheck that my project is ready to deploy. Tell me in simple steps what to click on Vercel. If a file is missing, create it. Also check that there are no secret keys in my code.",
    fields: [{ id: "live", type: "url", link: "live", label: "Your live app link", help: "Open it in a private window first, to check that anyone can see it.", required: true }, repo, { id: "phone", type: "image", label: "Screenshot of your app on a phone", required: true }],
    rubric: "Did the live link open (see the evidence)? A basic-looking page that opens is a full success. If the link didn't open but the repo and phone screenshot show real effort, still score generously.",
    example: "A plain page on vercel.app that opens, the repo behind it, and a phone screenshot.",
    twist: { title: "Nobita pressed the big red button!", body: "Your gadget is live and the judges are opening your link right now. You have **2 minutes** to demo it. Practise with the person next to you: what it does, who it's for, and your favourite part. Then write your demo in two or three sentences.", bonus: 50 },
  },
  {
    // The final project. Winners are picked with "Pick best answers" (gold, silver, bronze bonus on top).
    title: "Gadget Submission", max: 500, minutes: 90,
    story: "Every great inventor has one gadget they're proudest of. This is yours. Pick a project from our list, or bring your own invention to life, and show the world what you can build. The best gadget wins!",
    instructions: "This is your **final project**. You choose what to build:\n\n- **A project from our list:** pick one of the Dora-Code project ideas the organisers share with you.\n- **Your own innovation:** solve a problem you care about, your own way.\n\nThen:\n\n1. Write down the problem and who it helps.\n2. Build it with the tools you used today: GitHub, AI coding tools and agents.\n3. Put your code on GitHub and, if you can, deploy it so anyone can try it.\n4. Fill in the form below and press submit. You can send a better version until the timer ends.\n\nYour mentor marks every project. The organisers then crown the **best three**: gold wins **+75** extra Doracakes, silver **+50** and bronze **+25**.",
    checklist: ["I chose a project: one from the list or my own idea", "I wrote what problem it solves and who it helps", "My code is on GitHub", "It works: at least the main feature runs", "I added a screenshot, and a live link or demo video if I have one"],
    help: ["Not sure what to build? Pick the project from the list that sounds most fun to you, and keep it small.", "Start from the gadget you built in the earlier missions, and make it better.", "Stuck? Tap “I'm stuck” and a volunteer or mentor will come to help."],
    starter: "I'm building [project name] for [who it helps]. The problem is [what goes wrong today]. My app should let them [main thing it does].\nHelp me plan the smallest version that works, as a short list of steps. Then build step 1 with me.",
    fields: [
      { id: "kind", type: "choice", label: "Which kind of project is this?", options: ["A project from the Dora-Code list", "My own innovation"], required: true },
      { id: "name", type: "short_text", label: "Project name", help: "If you picked one from the list, use its name from the list.", required: true },
      { id: "problem", type: "long_text", label: "What problem does it solve, and for whom?", required: true },
      { id: "how", type: "long_text", label: "How does it work? What did you build it with?", help: "Tools, AI agents and anything you're proud of.", required: true },
      repo,
      { id: "live", type: "url", link: "any", label: "Live link or demo video", help: "Optional, but it helps the judges try your gadget.", required: false },
      { id: "screenshot", type: "image", label: "Screenshot of your gadget working", required: true },
    ],
    rubric: "Judge the whole project: a clear problem, a working main feature, the repo, and the effort and creativity shown. Projects from the list and own innovations count the same. Simple but working beats big but broken.",
    example: "A study-timer app from the list with a start button and a session history, code on GitHub and a live Vercel link.",
  },
];

for (const [i, m] of missions.entries()) {
  const n = i + 1;
  if ((await sql`select 1 from tasks where mission_number = ${n}`).length) continue;
  await sql.begin(async (tx) => {
    const [t] = await tx`insert into tasks ${tx({
      mission_number: n, title: m.title, story: m.story, instructions: m.instructions, checklist: sql.json(m.checklist), beginner_help: sql.json(m.help), starter_prompt: m.starter,
      fields: sql.json(m.fields), has_theme_wheel: !!m.wheel, max_points: m.max, duration_seconds: m.minutes * 60, status: "queued", queue_order: n,
    })} returning id`;
    await tx`insert into task_private values (${t.id}, ${m.rubric}, ${m.example})`;
    if (m.twist) await tx`insert into twists(task_id, title, body, bonus_points) values (${t.id}, ${m.twist.title}, ${m.twist.body}, ${m.twist.bonus})`;
  });
}
for (const [i, b] of BADGES.entries())
  await sql`insert into badges(key, name, line, how, icon, automatic, sort) values (${b.key}, ${b.name}, ${b.line}, ${b.how}, ${b.icon}, true, ${i}) on conflict do nothing`;

if (!(await sql`select 1 from timeline_items limit 1`).length) {
  const [setting] = await sql`select value->>'starts_at' as starts from site_settings where key = 'event'`;
  // Without an event date the sample starts at 9:00 (India time) a week from now. Edit it in the operator console.
  const start = setting?.starts ? new Date(setting.starts) : new Date(`${new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10)}T09:00:00+05:30`);
  let at = start.getTime();
  const plan: [string, string, number][] = [["Check-in", "Find your seat and open Magic Pocket.", 30], ["Welcome to Dora-Code", "What we'll build today, and how it works.", 20], ...missions.map((m, i): [string, string, number] => [`Mission 0${i + 1}: ${m.title}`, "", m.minutes]), ["Final demos", "Show off your gadget!", 40], ["Results and certificates", "The big reveal.", 20]];
  plan.splice(5, 0, ["Dorayaki break", "Stretch, snack and drink some water.", 30]);
  for (const [title, detail, minutes] of plan) {
    await sql`insert into timeline_items(title, detail, starts_at, ends_at) values (${title}, ${detail}, ${new Date(at)}, ${new Date(at + minutes * 60_000)})`;
    at += minutes * 60_000;
  }
}
const [n] = await sql`select (select count(*)::int from tasks) tasks, (select sum(max_points)::int from tasks where mission_number between 1 and 6) points, (select count(*)::int from badges) badges, (select count(*)::int from timeline_items) timeline`;
console.log(`ready: ${n.tasks} missions (${n.points} Doracakes), ${n.badges} badges, ${n.timeline} timeline items`);
await sql.end();
