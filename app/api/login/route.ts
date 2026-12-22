import { z } from "zod";
import { handler, parse } from "@/lib/action";
import { clientIp, createSession, rateLimit } from "@/lib/auth";
import { sql } from "@/lib/db";
import { Friendly } from "@/lib/errors";
import { verifyPassword } from "@/lib/passwords";

const schema = z.object({ email: z.string().trim().toLowerCase().min(1, "Type your email first.").max(200), password: z.string().min(1, "Type your password first.").max(200) });

export const POST = handler(async (req) => {
  const { email, password } = parse(schema, await req.json().catch(() => ({})));
  const wait = "Too many tries. Wait one minute, then try again.";
  await rateLimit(`login:${email}`, 5, 60, wait);
  // The whole hall shares one Wi-Fi address, so the per-address limit must fit a room full of students. See DECISIONS.md.
  await rateLimit(`login-ip:${await clientIp()}`, Number(process.env.LOGIN_IP_LIMIT || 300), 60, wait);
  const [u] = await sql`select u.id, u.role, u.active, u.must_change_password, c.password_hash from users u join credentials c on c.user_id = u.id where u.email = ${email}`;
  if (!u) throw new Friendly("We couldn't find this email. Use the same email you used in the Google Form. Still stuck? Ask a volunteer.", 404);
  if (!(await verifyPassword(password, u.password_hash))) throw new Friendly("That password doesn't match. Check for capital letters and try again, or tap “Forgot password?”.", 401);
  if (!u.active) throw new Friendly("This account is switched off. Please ask a volunteer.", 403);
  await createSession(u.id);
  return Response.json({ next: u.must_change_password ? "/profile/setup" : u.role === "mentor" ? "/mentor" : "/" });
});
