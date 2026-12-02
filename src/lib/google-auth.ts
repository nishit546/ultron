import crypto from "crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "ultron_google_session";

export const GOOGLE_READONLY_SCOPES = [
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/userinfo.profile",
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/youtube.readonly",
];

export const GOOGLE_WRITE_SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/youtube.force-ssl",
];

export interface GoogleSession {
  access_token: string;
  refresh_token?: string;
  expires_at: number; // epoch ms
  scope: string;
  email?: string;
  name?: string;
}

function getSecretKey(): Buffer {
  const secret =
    process.env.SESSION_SECRET ||
    process.env.GOOGLE_CLIENT_SECRET ||
    "ultron-fallback-dev-secret-32-chars!";
  return crypto.createHash("sha256").update(secret).digest();
}

function encryptSession(session: GoogleSession): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getSecretKey(), iv);
  const json = JSON.stringify(session);
  const encrypted = Buffer.concat([cipher.update(json, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

function decryptSession(token: string): GoogleSession | null {
  try {
    const buf = Buffer.from(token, "base64url");
    if (buf.length < 28) return null;
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const encrypted = buf.subarray(28);
    const decipher = crypto.createDecipheriv("aes-256-gcm", getSecretKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);
    return JSON.parse(decrypted.toString("utf8")) as GoogleSession;
  } catch {
    return null;
  }
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  );
}

export function getRedirectUri(origin: string): string {
  const isProduction = process.env.NODE_ENV === "production";
  const appUrl = process.env.APP_URL?.trim();

  if (isProduction && appUrl) {
    const canonicalUrl = new URL(appUrl);

    if (canonicalUrl.protocol !== "https:") {
      throw new Error("APP_URL must use HTTPS in production.");
    }

    return `${canonicalUrl.origin}/api/auth/google/callback`;
  }

  if (process.env.GOOGLE_REDIRECT_URI && origin.includes("localhost")) {
    return process.env.GOOGLE_REDIRECT_URI;
  }

  return `${origin.replace(/\/+$/, "")}/api/auth/google/callback`;
}

export async function saveGoogleSession(session: GoogleSession): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, encryptSession(session), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });
}

export async function clearGoogleSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getGoogleSession(): Promise<GoogleSession | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(COOKIE_NAME)?.value;
  if (!raw) return null;
  const session = decryptSession(raw);
  if (!session) return null;

  // Refresh token if expired or expiring within 60 seconds
  if (Date.now() > session.expires_at - 60_000 && session.refresh_token) {
    const refreshed = await refreshGoogleAccessToken(session);
    if (refreshed) {
      await saveGoogleSession(refreshed);
      return refreshed;
    }
  }
  return session;
}

async function refreshGoogleAccessToken(
  session: GoogleSession
): Promise<GoogleSession | null> {
  if (!session.refresh_token || !isGoogleOAuthConfigured()) return null;
  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        refresh_token: session.refresh_token,
        grant_type: "refresh_token",
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return {
      ...session,
      access_token: data.access_token,
      expires_at: Date.now() + (data.expires_in ?? 3600) * 1000,
      scope: data.scope || session.scope,
    };
  } catch {
    return null;
  }
}

export function hasScope(session: GoogleSession | null, scope: string): boolean {
  if (!session?.scope) return false;
  return session.scope.split(" ").includes(scope);
}
