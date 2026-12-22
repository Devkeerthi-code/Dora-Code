// 1,000 students log in, open the home page, hold a live connection and submit once, inside 5 minutes.
//   k6 run -e BASE=https://your-preview.vercel.app -e LOAD_PASSWORD=... load-test/k6-event.js
// Prepare the students first with load-test/seed-users.ts. See README.md, "Load test".
import http from "k6/http";
import { check, sleep } from "k6";

const BASE = __ENV.BASE || "http://localhost:3000", USERS = Number(__ENV.USERS || 1000);
export const options = {
  scenarios: { students: { executor: "per-vu-iterations", vus: USERS, iterations: 1, maxDuration: "6m" } },
  thresholds: {
    "http_req_duration{name:event}": ["p(95)<1500"], "http_req_duration{name:me}": ["p(95)<1500"], "http_req_duration{name:submit}": ["p(95)<2500"], checks: ["rate>0.99"],
  },
};
const json = { headers: { "Content-Type": "application/json" } }, get = (path, name, more = {}) => http.get(BASE + path, { tags: { name }, ...more });

export default function () {
  sleep(Math.random() * 60); // the hall logs in over about a minute
  const login = http.post(`${BASE}/api/login`, JSON.stringify({ email: `load-${__VU}@example.com`, password: __ENV.LOAD_PASSWORD }), { ...json, tags: { name: "login" } });
  if (!check(login, { "logged in": (r) => r.status === 200 })) return;
  check(get("/", "home"), { "home page": (r) => r.status === 200 });
  const event = get("/api/state/event", "event");
  check(event, { "event state": (r) => r.status === 200 });
  check(get("/api/state/me", "me"), { "my state": (r) => r.status === 200 });
  // k6 can't read a stream while doing other things, so the connection is held first and the work is sent after it.
  get("/api/stream", "stream", { timeout: `${45 + Math.random() * 60}s`, responseType: "none" });
  check(get("/api/leaderboard?full", "leaderboard"), { leaderboard: (r) => r.status === 200 });
  const task = event.json("tasks").find((t) => t.title === "Load test mission");
  sleep(Math.random() * 60);
  const sent = http.post(`${BASE}/api/submit`, JSON.stringify({ task_id: task && task.id, answers: { answer: "A hat that reads homework aloud." } }), { ...json, tags: { name: "submit" } });
  check(sent, { submitted: (r) => r.status === 200 });
}
