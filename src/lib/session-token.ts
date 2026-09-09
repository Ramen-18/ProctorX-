export const SESSION_COOKIE_NAME = "proctorx_session";
export const SESSION_TTL_MS = 1000 * 60 * 60 * 12;

export type Session = { userId: number; role: string; exp: number };

const SECRET = process.env.SESSION_SECRET || "proctorx-dev-secret-key-2024";

function secureCompare(expected: string, actual: string): boolean {
  if (expected.length !== actual.length) return false;

  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) {
    diff |= expected.charCodeAt(i) ^ actual.charCodeAt(i);
  }

  return diff === 0;
}

async function signPayload(payload: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function verifySessionToken(token?: string): Promise<Session | null> {
  if (!token) return null;

  const parts = token.split(".");
  if (parts.length !== 4) return null;

  const [userId, role, exp, sig] = parts;
  if (!userId || !role || !exp || !sig) return null;

  const payload = `${userId}.${role}.${exp}`;
  const expected = await signPayload(payload);
  if (!secureCompare(expected, sig)) {
    return null;
  }

  const expNum = Number(exp);
  if (!expNum || Date.now() > expNum) return null;

  return { userId: Number(userId), role, exp: expNum };
}
