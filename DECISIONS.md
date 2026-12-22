# Decisions

Choices made while building Magic Pocket where the brief left room, or where I changed something from it. Newest questions for you are at the end.

## Platform

- **Neon Postgres instead of Supabase** (asked for by the organiser). Neon has no auth, realtime or file storage, so these are built on the one database:
  - **Login:** scrypt password hashes in `credentials`, sessions as random tokens stored only as SHA-256 hashes, in an httpOnly, SameSite=Lax cookie for 3 days. Server actions check the Origin header.
  - **Live updates:** writes call `pg_notify('mp_event', …)`; each server listens on one connection and streams to browsers over Server-Sent Events (`/api/stream`). Messages carry no data, only "this changed", and each browser then fetches what it's allowed to see. If a browser misses messages it resyncs on reconnect.
  - **Pictures:** stored in Postgres as `bytea`, at most ~200 KB each after the browser shrinks them. `shortcut: images in Postgres, move to object storage (Vercel Blob or R2) past ~1,000 students or for big galleries.`
  - **Row-level security** still guards students' rows: student requests run as the role `mp_student` with the user's id set per transaction.
- **Region:** Vercel `sin1` (Singapore), next to Neon's Singapore region, the closest pair to Bengaluru.
- **Points are an append-only ledger** (`points_ledger`); totals are sums, and the leaderboard is a cached table refreshed at most every 5 seconds, so 1,000 phones don't recount on every change.

## Security

- **Admin passwords** are read only in `scripts/seed-admins.ts`, hashed, and never printed. `.env.example` leaves them blank. `npm run check:secrets` (also in CI) searches the repo and the build for the real values and prints only names.
- **Login rate limits:** 5 tries a minute per email, as the brief says. **Per internet address I allow 300 a minute (`LOGIN_IP_LIMIT`) instead of 5,** because the whole hall shares the college Wi-Fi's one public address, and 5 would lock out the room in the first minute.
- Links in emails, QR codes and share pages use `SITE_URL`, so a forged Host header can't change them.
- The public big screen, share cards and certificate verify page show nicknames, names and points only: never email, phone or USN. The full certificate (with USN) opens only for its owner and operators.
- Link checks fetch students' URLs server-side with a timeout and refuse private network addresses.
- Students' text goes to the grader inside clear delimiters. Attempts to instruct the AI are flagged `injection_attempt` and are never approved automatically.

## Registrations

- The login email is the form's **Email Address** column; the typed **Email** column is kept as `typed_email` only. Duplicates: the newest timestamp wins. Names and USNs are trimmed; USNs uppercased.
- Once a student finishes their profile, the sync no longer changes fields they edited.
- Students missing from the sheet are marked `inactive_in_sheet`, never deleted. **A CSV upload doesn't mark anyone inactive**, because a CSV may be a partial list.
- Dates in the sheet are read as day/month or month/day by checking which one fits all rows.

## Missions, timers and points

- A mission's timer runs from release. **Missions close when the timer ends** (checked whenever anyone loads the event, and by the cron), and late submits are refused with a friendly message.
- **Speed bonuses are paid when the mission closes**, ranked by submission time among approved work, and re-settled if a later approval changes the order. Paying them during the mission would change as grades arrive.
- **Retract** keeps status `retracted` and keeps all work. Releasing it again starts a fresh timer.
- **Approval without AI** (AI off or failed): a genuine attempt is scored as attempt 0.8, creativity 0.5, which lands in the friendly middle of the brief's scale. The operator can set any score.
- **Best-answer bonus** is added on top of a mission's maximum.
- Work flagged `injection_attempt`, `unsafe` or `needs_human_look`, or similar to another (> 0.9), is never approved automatically. Similarity is a flag only and never lowers points.
- **GitHub checks** use the public API (60 calls an hour without `GITHUB_TOKEN`). When GitHub rate-limits us the result is "unknown" and the grader is told to assume the best: nobody loses points for it.

## AI

- Grader: `GRADER_MODEL`, default `claude-haiku-5-5`, as the brief says. Strict JSON output, validated with Zod, retried once. Runs in a Postgres queue at most 5 at a time, with backoff, started right after each submit and by the cron.
- Ask Doraemon uses `HELPER_MODEL` (default: the grader's model), streams its answer, and has three levels: hint, steps, full answer.
- The end-to-end test uses a small fake Claude server, so it costs nothing and gives the same answers every run. The real grader is checked by `npm run test:grader`.

## Site editor

- **Version history covers the look and words** (theme, content blocks, sections). It doesn't roll back live switches such as the finale buttons or a frozen leaderboard, so restoring an old look can't reopen the finale by accident.
- Saving the Switches page keeps the live values of "freeze leaderboard" and check-in, which operators change during the event.
- No Doraemon character art is drawn or embedded. The app uses simple original icons until the organisers upload their own licensed pictures.

## Front end

- **No page-wide loading screen** (`app/loading.tsx`). With it, Next 15.5 sometimes left a menu click stuck on the loading screen (8 of 25 clicks in a test). Without it, 0 of 100 got stuck. Pages wait on the old screen instead, which is short because pages load in well under a second.
- Buttons that save show their own "working" state instead of React transitions, for the same reason.
- When a phone's live connection opens, the server tells it the newest change it has seen, and the phone refetches if its page was drawn just before that change. Without this, a page opened at the moment of a release could miss it until the next change.
- Icons inside cards and certificates are drawn once as small PNGs and reused: each inline SVG cost ~130 ms, and a certificate had 95 of them (11 s, now ~1.2 s).

## Undo for every staff change

- **One general undo, not one per button.** Every operator, master, mentor and volunteer action runs as a single database transaction (`inAction` in `lib/db.ts`). Inside it, every query joins that transaction, so an action either fully happens or not at all. Triggers (migration `004_undo.sql`) copy each row the action changes into `change_log`. `undo_action()` puts those rows back: it deletes what was added, restores what was edited, and re-adds what was deleted, parents first.
- **It never overwrites newer work.** If any row the action touched has changed again since (by anyone, students included), the undo is refused and nothing changes. Points, badges and the submission's own score are exceptions: they are worked out again after an undo, so later point changes don't block it.
- **It never deletes student work.** Undoing the creation of a student or a mission that already has submissions is refused.
- **Background work belongs to its button.** Work a button leaves for later (`laterInAction`), and AI grades from a job that button queued (`grading_jobs.action_id`), are recorded under that button. So undoing "Close early", "Re-grade with AI" or "Run the grading queue" takes those changes back too. Grading other waiting work during "Close early" is ordinary queue work and is not part of its undo. Undoing "Run the grading queue" leaves those jobs waiting again, so the queue will grade them again later.
- **Where:** after every operator or master button, a bar at the bottom of the screen says what happened and offers **Undo** for 30 seconds, even if the dialog has closed. Also **Operator console → Undo changes** lists every staff change with an Undo button. An undo is itself a change, so undoing it brings the original back.
- **Who:** operators can undo operator, mentor and volunteer changes. Only the master can undo master-only changes (people, roles, look, site text).
- **What it can't take back:** things outside the database. An announcement people already read, a password-reset email, a login that was signed out, and AI calls already paid for. Students' own actions (submitting, voting, feedback) are theirs and aren't listed.

## Mentors instead of the AI grader

- **Why:** AI grading was too slow on the event key, and six mentors are in the room. AI grading is switched off on the event database (`toggles.ai_grading = false`); the code stays, so it can be switched back on. Ask Doraemon still uses AI.
- **A new `mentor` role**, with `users.mentor_id` linking each student to one mentor (migration `002_mentors.sql`). Mentors count as staff (live updates, help queue) but are not operators: `isOperator` now means operator or master only.
- **Marks in Doracakes.** A mentor types mission marks (up to the mission's mission share, e.g. 50 of 100) and creativity marks (e.g. up to 15). They become the same 0–1 scores the points maths already used, so participation, the speed bonus, the 60% effort top-up, badges and the leaderboard all work unchanged. A mentor's marks count at once; no approval step.
- **Only their own students.** The page, the marking action and the picture route all check `mentor_id`.
- **Even groups:** each unassigned student goes to the mentor with the fewest, taking students in course order so every group gets a mix. On 22 Dec 2026: 22, 22, 22, 22, 22 and 21.
- **Groups look after themselves.** `assign_mentors()` (migration 003) is the one place students get a mentor: the setup script, every registration sync and the People editor call it. A student whose mentor is removed or switched off moves to the mentor with the fewest students; nobody else moves. The master can pick a student's mentor by hand in People.
- **Marks are tied to what the mentor saw.** A save names the version the mentor read; if the student has sent a newer one, it is refused and the mentor sees the new work. A mentor's marks on a version are never replaced by the AI, even if AI grading is switched back on. An organiser's hand-set score still wins over both, and the mentor sees a note saying so.
- **Below 30% of the mission marks is not a "genuine try"**, as before, so it gets no effort top-up. The mentor sees the exact total before saving.
- **Placeholder mentors** `Mentor 1`–`Mentor 6` (`mentorN@dora-code.local`) until the organisers send real names. Their generated passwords are only in `mentor-logins.txt`, outside the project.

## AI provider

- **Gemini as well as Claude.** The organiser supplied a Gemini key. Claude is used when `ANTHROPIC_API_KEY` is set (the browser tests rely on that), otherwise Gemini through its REST API, with no extra package. The same prompts, grade schema and refusal handling apply to both.
- **Default Gemini model `gemini-3.5-flash-lite`.** On 22 Dec 2026 `gemini-2.5-flash` was retired for new users and `gemini-3.5-flash` was answering "high demand"; the lite model read screenshots correctly in about 8 s.
- The dashboard cost estimate shows 0 for Gemini, because its prices aren't listed in the code. Check spend in Google AI Studio.

## Look

- **Styled after an animation studio's desk**, in the spirit of the Shin-Ei Animation Doraemon page the organiser pointed to: teal screen-tone background, periwinkle storyboard paper for the welcome and login, coloured index tabs (red, orange, teal, pink) for the menu, a film-strip edge on missions, a dark-teal footer band. Only the colours and shapes are borrowed. **No images, logos or character art from that site are used**; the organisers' own licensed artwork goes into the image slots (Site editor → Images), for example `img.hero` on the welcome sheet.
- Every text colour was checked against its background for WCAG AA: white on the dark teal (4.6), on red (4.8) and on periwinkle (4.5); ink `#0F2A3F` on the page teal (4.9), orange and pink.
- Fonts: Fredoka for headings, Nunito for text. The master can still change all of it in Site editor → Look; these are only the defaults.

## Deployment

- `vercel.json` has a cron every minute (grading) and every 2 minutes (sheet sync). **These need Vercel Pro**; on the free plan, remove the `crons` block and use an external cron service. The README explains both. Without any cron the event still runs: grading starts on each submit, and missions close on time.
- Password-reset email goes through SMTP (Resend). `SMTP_FROM` must be on a verified domain.

## For you to do

1. Fill in `.env.local` yourself: `OPERATOR_INITIAL_PASSWORD`, `MASTER_INITIAL_PASSWORD`, `ANTHROPIC_API_KEY`, `GOOGLE_SERVICE_ACCOUNT_JSON` (and share the sheet with that account), `SMTP_FROM`, `CRON_SECRET`, `SITE_URL`. Then run `npm run db:seed-admins`.
2. **Rotate the Resend key and the Neon database password**: both were pasted in a chat, so treat them as seen.
3. Pick a Vercel plan for the crons, or set up the external cron.
4. Run `npm run test:grader` once the key is in, and the k6 load test against a preview.
