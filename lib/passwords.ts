import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((res, rej) => scrypt(password.normalize("NFKC"), salt, 32, (e, k) => (e ? rej(e) : res(k))));

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString("base64url")}.${(await derive(password, salt)).toString("base64url")}`;
}
export async function verifyPassword(password: string, stored: string) {
  const [salt, key] = stored.split(".").map((p) => Buffer.from(p, "base64url"));
  return timingSafeEqual(await derive(password, salt), key);
}
