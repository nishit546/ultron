import { NextRequest, NextResponse } from "next/server";
import {
  getRedirectUri,
  isGoogleOAuthConfigured,
  saveGoogleSession,
} from "@/lib/google-auth";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const error = req.nextUrl.searchParams.get("error");

  if (error || !code) {
    return NextResponse.redirect(
      new URL(`/?auth_error=${encodeURIComponent(error || "missing_code")}`, req.url)
    );
  }

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(
      new URL("/?auth_error=google_not_configured", req.url)
    );
  }

  try {
    const redirectUri = getRedirectUri(req.nextUrl.origin);
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      const errText = await tokenRes.text();
      console.error("Google token exchange error:", errText);
      return NextResponse.redirect(
        new URL("/?auth_error=token_exchange_failed", req.url)
      );
    }

    const tokenData = await tokenRes.json();

    // Fetch user profile
    let email: string | undefined;
    let name: string | undefined;
    try {
      const userRes = await fetch(
        "https://www.googleapis.com/oauth2/v2/userinfo",
        {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        }
      );
      if (userRes.ok) {
        const user = await userRes.json();
        email = user.email;
        name = user.name;
      }
    } catch {
      // Optional
    }

    await saveGoogleSession({
      access_token: tokenData.access_token,
      refresh_token: tokenData.refresh_token,
      expires_at: Date.now() + (tokenData.expires_in ?? 3600) * 1000,
      scope: tokenData.scope || "",
      email,
      name,
    });

    return NextResponse.redirect(new URL("/?auth=connected", req.url));
  } catch (err) {
    console.error("OAuth callback error:", err);
    return NextResponse.redirect(
      new URL("/?auth_error=callback_exception", req.url)
    );
  }
}
