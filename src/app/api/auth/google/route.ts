import { NextRequest, NextResponse } from "next/server";
import {
  getRedirectUri,
  GOOGLE_READONLY_SCOPES,
  GOOGLE_WRITE_SCOPES,
  isGoogleOAuthConfigured,
} from "@/lib/google-auth";

export async function GET(req: NextRequest) {
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(
      new URL("/?auth_error=google_not_configured", req.url)
    );
  }

  const mode = req.nextUrl.searchParams.get("mode") || "readonly";
  const scopes =
    mode === "write"
      ? [...GOOGLE_READONLY_SCOPES, ...GOOGLE_WRITE_SCOPES]
      : GOOGLE_READONLY_SCOPES;

  const origin = req.nextUrl.origin;
  const redirectUri = getRedirectUri(origin);

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID!);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", scopes.join(" "));
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("include_granted_scopes", "true");
  authUrl.searchParams.set("prompt", "consent");

  return NextResponse.redirect(authUrl.toString());
}
