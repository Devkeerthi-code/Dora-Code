# Magic Pocket

The event web app for **Dora-Code** (Accelerate RVCE): missions with live timers, AI grading that is kind to beginners, Doracake points, a live leaderboard, "Ask Doraemon", an "I'm stuck" queue, gadget badges, a big-screen view, and an end-of-event finale with result cards and certificates.

Built with Next.js 15 (App Router), TypeScript, Tailwind and **Neon Postgres**. Neon does the work Supabase would have done (see `DECISIONS.md`): logins, live updates (Postgres `LISTEN/NOTIFY` streamed to browsers) and uploaded pictures all live in the one database.

Three kinds of people use it:

| Who | Signs in as | Gets |
|---|---|---|
| Students | the email from the Google Form, starter password at first | `/` home, missions, leaderboard, timeline, profile, finale |
| Operator | `OPERATOR_EMAIL` | `/operator`, the event console |
| Master | `MASTER_EMAIL` | everything above, plus `/master`, the site editor |

---

## Set up from zero

You need Node 24, a Neon account, a Vercel account, a Google Cloud account, an Anthropic API key and a mail account (Resend works).

### 1. Install

```bash
npm install
cp .env.example .env.local
```

Every setting is explained in `.env.example`. Fill `.env.local` as you go through the steps below. **Never commit `.env.local`** (git already ignores it).

### 2. Database (Neon)

1. In Neon, create a project in the **Singapore** region (closest to Bengaluru, and next to the Vercel region in `vercel.json`).
2. Copy the **pooled** connection string (its host contains `-pooler`) into `DATABASE_URL`.
3. Create the tables and the event content:

```bash
npm run db:migrate     # tables, security rules, functions; safe to run again
npm run db:seed        # the 5 missions, badges, timeline, default words and look; safe to run again
```

### 3. Admin accounts

Type the two passwords into `.env.local` yourself (`OPERATOR_INITIAL_PASSWORD`, `MASTER_INITIAL_PASSWORD`). Don't paste them into chats, tickets or this README. Then:

```bash
npm run db:seed-admins
```

It creates or updates the two accounts and prints only the emails. You can delete the two password lines from `.env.local` afterwards. To change a password later, sign in and use **Profile → Change password**.

### 4. Registrations from the Google Sheet

1. In Google Cloud Console, create a project, enable the **Google Sheets API**, and create a **service account**. Under *Keys*, add a JSON key and download it.
2. Open the registrations sheet and **Share** it with the service account's `client_email` as **Viewer**.
3. Put the key file into `.env.local` as one base64 line:
   - macOS/Linux: `base64 -w0 key.json`
   - Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("key.json"))`
4. Set `REGISTRATION_SHEET_ID` to the ID in your sheet's address (the part after `/d/`). It is kept out of the repo because the sheet holds students' contact details. With no service account, the app reads the sheet through its CSV export, so in Google Sheets set **Share → General access → Anyone with the link: Viewer**. The responses must be on the first tab, or set `REGISTRATION_SHEET_GID`.

The sync runs every 2 minutes (cron) and from the **Sync now** button. If Google fails on the day, download the sheet as CSV and use **Or upload the sheet as a CSV** on the operator overview. New students get `STUDENT_DEFAULT_PASSWORD` and must pick their own at first login.

### 4b. Mentors (marking by hand)

Six mentors mark the work instead of the AI. `npm run db:mentors -- "<a folder outside the project>"` creates the mentor accounts, writes their logins to `mentor-logins.txt` in that folder, and gives every student without a mentor to the mentor with the fewest students. Run it again after importing more students. Switch **AI grading** off in the operator console (it is off on the event database).

Each mentor logs in at the normal login page and lands on **My students**: pick the mission, open each piece of work, type the mission and creativity marks (the limits come from the mission's weights), add an optional note, and press **Save marks**. Points, the leaderboard and badges update at once. Taking part and the speed bonus are still added automatically. The master can change anyone's role (including to Mentor), or move a student to another mentor, in Site editor → People. New students from the registration sync get a mentor automatically, and a mentor who is removed or switched off has their students shared out to the others.

### 5. Claude (AI grading and Ask Doraemon)

Create a key in the Claude Console and set `ANTHROPIC_API_KEY`. `GRADER_MODEL` is `claude-haiku-5-5` (cheap and fast); set it to a stronger model if you want. Or set `GEMINI_API_KEY` instead (from Google AI Studio): when there is no Claude key, grading and Ask Doraemon use Gemini, by default `gemini-3.5-flash-lite`. Without either key the site still works: operators approve work by hand and Ask Doraemon says it's resting.

Check the grader is kind enough before the event (costs a cent or two):

```bash
npm run test:grader    # 12 made-up beginner answers; every genuine one must score at least 0.7
```

### 6. Email (password resets)

With Resend: `SMTP_PASS` is your Resend API key, and `SMTP_FROM` must be an address on a domain you **verified in Resend** (for example `Magic Pocket <pocket@your-domain.in>`). Resend's test address `onboarding@resend.dev` only delivers to the Resend account owner. Without email, students ask a volunteer, and the master resets the password from Site editor → **People**.

### 7. Deploy on Vercel

1. Push the folder to a GitHub repo and import it in Vercel (framework: Next.js; nothing else to change).
2. Add every variable from `.env.local` under *Settings → Environment Variables* (Production and Preview), except `DATABASE_TRANSPORT`: that one is only for a laptop on a network that blocks the database port, and Vercel reaches Neon directly. Set `SITE_URL` to the final address, such as `https://magic-pocket.vercel.app`.
3. Set `CRON_SECRET` to a long random text (`openssl rand -hex 32`).
4. Deploy.

**Cron.** `vercel.json` asks Vercel to call the sheet sync every 2 minutes and the grading queue every minute. Vercel's free Hobby plan only allows daily crons, and the deploy fails with these. Either use Vercel Pro, or delete the `crons` block and use a free external cron (for example cron-job.org) to call these two addresses with the header `Authorization: Bearer <CRON_SECRET>`:

- `GET https://<your site>/api/cron/sync-registrations` every 2 minutes
- `GET https://<your site>/api/cron/grade` every minute

The grading cron is a safety net: grading already starts the moment a student submits, and missions close when their timer ends. Without it, a failed grading call waits until the next submission or until the operator presses **Run the grading queue** on the Task pocket.

### 8. Before the event

- Sign in as master and open **Site editor**: upload the organisers' logos and artwork under **Images**, check the words, colours and certificate (there's a live preview). The app ships with no Doraemon character art on purpose: use only artwork the organisers have the rights to.
- For the welcome page, add up to 6 pictures under **Site editor → Look → Welcome page pictures**. They show behind the login card as blue pencil sketches, one after another. Use only pictures you have the right to use.
- Run a **load test** against a preview deploy on a Neon branch (below).
- Check that no secret leaked: `npm run check:secrets` (it reads the real values from `.env.local`, prints only the names of anything it finds, and also searches the last build).

---

## Event-day runbook (operator)

Keep **Operator console → Overview** open on your laptop and **Big screen** (`/screen`, no login) on the projector.

**Doors open (30 min before)**
1. Overview → **Sync now**. Check the count of students and "still use the starter password".
2. **Announce & timeline** → check the event start time and the timeline. Send a welcome under **Announcements**.
3. The **Big screen** shows the check-in code if check-in is switched on.

**Each mission**
1. **Task pocket** → the next mission → **Release to everyone now**. Every student sees it within a second or two, with the timer.
2. Watch **Monitor** for that mission: how many started, submitted, are stuck. Keep **Help queue** open for volunteers. "I'm stuck" calls appear there live; press **Resolved** when done.
3. Halfway through, press **Fire the twist** (the twist pops up on every screen and pays its bonus).
4. Need more time? Type the **Minutes to add** and press **Add**: every student's timer updates live. **Pause timer / Resume timer** for a fire drill.
5. Released by mistake? **Retract**: it disappears from screens, work is kept, and you can release it again.
6. When the timer ends the mission closes by itself and speed bonuses are settled. You can also press **Close early**.

**Grading**
1. Grades arrive in the mission's review table ("Ready to approve"). Read the student feedback, then **Approve** or **Approve all AI grades**. Students see points and feedback only after approval.
2. Anything marked *Tried to instruct the AI*, *Very similar to another*, *Needs a person* or *AI couldn't grade* is never approved automatically: open it and decide. Similarity is only a hint, never a penalty.
3. **Pick best answers**, then **Confirm winners**, gives the bonus for the best answers in a mission.
4. **People & points** → **Give Doracakes** or **Give badge** for anything special.

**Finale (three separate buttons, in this order, on the Finale page)**
1. **Open Feedback Form**: students must answer it before anything else.
2. **Release Result Cards**: each student gets a shareable card.
3. **Release Certificates**: PDF and PNG certificates with a QR code that anyone can verify.

Each one can be undone (**Close Feedback Form**, **Hide Result Cards**, **Hide Certificates**). Download results from Overview (**Overall results (CSV)**, **Feedback (CSV)**).

---

### Undoing a mistake

After every button you press in the operator console or site editor, a bar at the bottom of the screen offers **Undo** for 30 seconds. Later, open **Operator console → Undo changes** to undo any change in the list. If something changed the same thing afterwards, undo the newer change first. Undoing an undo puts the change back.

## Troubleshooting

| Problem | What to do |
|---|---|
| A student can't log in | Make sure they use the email from the Google Form (the column *Email Address*). Site editor → **People** → search → **Reset password** sets the starter password again (master account). |
| A student isn't in the list | Sync now. Still missing? Their form row may be missing. Add them by CSV upload with one row. |
| Sync says Google failed | Without a service account: check the sheet is shared as “Anyone with the link: Viewer”. With one: check the sheet is shared with the service account and `GOOGLE_SERVICE_ACCOUNT_JSON` is one base64 line. Meanwhile use the CSV upload. |
| Missions don't appear live | Students' pages refresh themselves when the connection comes back, at most a few seconds later. Ask them to reload once. |
| Grades stuck at "Sent to the AI" | Press **Run the grading queue** on the Task pocket. Check `ANTHROPIC_API_KEY` or `GEMINI_API_KEY` and that provider's status page. If AI is down, switch **AI grading** off in Site editor → Switches and approve by hand. |
| Too many "AI couldn't grade" | Open them and approve by hand. Nothing is lost. |
| "Too many tries" at login for the whole hall | The limit per internet address is `LOGIN_IP_LIMIT` per minute (300). Raise it in Vercel and redeploy. |
| Reset emails don't arrive | `SMTP_FROM` must use a domain verified at Resend. Reset by hand meanwhile. |
| The site looks wrong after editing | Site editor → **Versions** → restore the version saved before the change. |
| Something odd happened | Site editor → **Audit log** shows who did what, and the values before and after. |

---

## Development

```bash
npm run dev            # http://localhost:3000
npm run typecheck && npm run lint
npm test               # unit tests; the database tests also need TEST_DATABASE_URL (a throwaway database whose name contains "test")
npm run test:e2e       # the whole event day in a browser (needs TEST_DATABASE_URL on localhost and Chrome installed)
npm run check:secrets
```

The end-to-end test makes its own throwaway accounts with generated passwords, uses a fake Claude server, and never touches the real admin accounts.

### Load test

`load-test/k6-event.js` has 1,000 students log in, open the home page, hold the live connection and submit, all within about 5 minutes. Run it against a **preview deploy that uses a Neon branch**, never the event database:

```bash
# 1. Students for the test, in the branch database
DATABASE_URL=<branch url> LOAD_TEST_DATABASE=yes LOAD_PASSWORD=<any> npx tsx load-test/seed-users.ts
# 2. Install k6 (https://k6.io/docs/get-started/installation/), then
k6 run -e BASE=https://<preview>.vercel.app -e LOAD_PASSWORD=<same> load-test/k6-event.js
```

It fails if 95% of page and data requests take longer than 1.5 s, submits longer than 2.5 s, or more than 1% of checks fail. Raise `LOGIN_IP_LIMIT` on the preview first, because every k6 student comes from your one address.

## Animations

The opening (on the login page, once per browser session, with Skip and Replay) and the character pop-ups live in `components/anim/`. Supplied character artwork and dialogue are used by the shared `public/anim/experience.js` runtime; `components/anim/popups.tsx` manages its queue. The display font is Bangers (OFL, `public/anim/OFL.txt`).

Preview page with made-up events: `/anim-preview` under `npm run dev`. In a production build it is off unless `ANIM_PREVIEW=1`.

To switch the animations off, remove `<Intro />` from `app/login/page.tsx` and `<AppCues />` from `components/shell.tsx`.

## Safwan's 2D animation enhancement

Open `START-DEMO.html` after extracting the project. This opens
`public/anim/index.html`, a standalone demo with sample mission states and points.
It does **not** need Node, PostgreSQL, access to the team database, or external APIs.
The demo opens with the cinematic intro automatically. Click the pink door,
then start/submit/approve a sample mission or use the Manga Dev-Tools buttons.

For an HTTP preview during development, visit `http://localhost:3000/anim/index.html`.
Do not visit the database-dependent root URL until the normal environment has been configured.
The original `/anim-preview` route remains available with the normal database setup.

The real login page and existing student cue hooks use the shared animation
runtime in `public/anim/experience.js`, its scoped stylesheet, and
`components/anim/experience.ts`. The supplied images are used directly;
no 3D character modelling or alternate mascots. The existing database,
migrations, API routes, authentication, scoring, timers, operator controls,
mentor grading and certificate code were not changed by this enhancement.
The offline demo is not a production event interface, and its sample approvals and
points never write to the database. Obtain all artwork and music permissions before public use.

### Audio and extra reactions
The opening track is `public/anim/intro-theme.mp3`; the softly looping
signed-in soundtrack is `public/anim/chill.mp3`. Both attempt automatic playback,
with a first-click/keypress fallback for browsers that block it. The same
on/off setting is remembered for both tracks in local storage. A small floating
music switch on authenticated screens controls playback; logout stops the track.
The public projector, login and share/verify pages never play the background track.
An intro can still be skipped. There is no forced audio if the user has muted it.

The existing events now also trigger Shizuka's welcome guidance, a session start,
badge awards, announcements, theme selection, help requests/resolution, check-in
and mission closure. These cues read existing state, never change it.
To inspect the reactions, open `/anim-preview` with the development server running. To test reactions directly on the real signed-in Home screen, use `/?animtest=1` in development. This panel previews the animation without writing event data and is absent in production. The opening plays once on the login page per tab; use a fresh incognito window or the Replay intro button to repeat it. The chill track has had the silent lead-in/out removed for more immediate playback.

For dependency-free checks (Node 24 recommended), run:
```bash
node scripts/test-animation-offline.cjs
node scripts/test-cue-events.cjs
```

To integrate, review the changes on a separate branch. Run npm install,
npm run typecheck, npm test, npm run build and the existing end-to-end tests
with a throwaway test database before merging. The current editing environment
could not install uncached npm dependencies or open the local browser preview;
production integration and rendered visual checks remain to be done.
