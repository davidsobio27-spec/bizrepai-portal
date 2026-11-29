import "server-only";
import bcrypt from "bcryptjs";

const COST = 12;
let dummyHash: string | null = null;

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, COST);
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/** Burn equivalent time when the username doesn't exist (no user enumeration). */
export async function fakeVerify(password: string): Promise<false> {
  dummyHash ??= await bcrypt.hash("not-a-real-password", COST);
  await bcrypt.compare(password, dummyHash);
  return false;
}
