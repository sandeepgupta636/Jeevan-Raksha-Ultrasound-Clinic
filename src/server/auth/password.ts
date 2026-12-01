import "server-only";
import argon2 from "argon2";

const argon2Options = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export function hashAdminPassword(password: string): Promise<string> {
  return argon2.hash(password, argon2Options);
}

export function verifyAdminPassword(
  passwordHash: string,
  password: string,
): Promise<boolean> {
  return argon2.verify(passwordHash, password);
}
