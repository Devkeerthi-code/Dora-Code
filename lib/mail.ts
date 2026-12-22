import "server-only";
import nodemailer from "nodemailer";
import { Friendly } from "./errors";
import { baseUrl } from "./url";

export async function sendResetMail(to: string, token: string) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_FROM) throw new Friendly("Reset emails aren't switched on yet. Please ask a volunteer to reset your password.");
  const link = `${await baseUrl()}/reset?token=${token}`;
  try {
    await nodemailer.createTransport({ host: SMTP_HOST, port: Number(SMTP_PORT || 465), secure: Number(SMTP_PORT || 465) === 465, auth: { user: SMTP_USER, pass: SMTP_PASS } }).sendMail({
      from: SMTP_FROM, to, subject: "Choose a new Magic Pocket password",
      text: `Hi!\n\nOpen this link to choose a new password. It works for one hour:\n${link}\n\nIf you didn't ask for this, you can ignore this email.\n\nMagic Pocket, Dora-Code`,
      html: `<div style="font-family:sans-serif;max-width:460px;margin:auto;color:#0F2A3F"><h2>Choose a new password</h2><p>Tap the button below. It works for one hour.</p><p><a href="${link}" style="display:inline-block;background:#1C7F98;color:#fff;padding:12px 22px;border-radius:12px;text-decoration:none;font-weight:bold">Choose a new password</a></p><p style="font-size:13px">If you didn't ask for this, you can ignore this email.</p></div>`,
    });
  } catch (e) {
    console.error("reset mail failed:", (e as { responseCode?: number; code?: string }).responseCode ?? (e as { code?: string }).code ?? "unknown");
    throw new Friendly("We couldn't send the email. Please ask a volunteer to reset your password.", 502);
  }
}
