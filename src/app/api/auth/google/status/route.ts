import { NextResponse } from "next/server";
import {
  clearGoogleSession,
  getGoogleSession,
  hasScope,
  isGoogleOAuthConfigured,
} from "@/lib/google-auth";
import type { GoogleAuthStatus } from "@/lib/types";

export async function GET() {
  const configured = isGoogleOAuthConfigured();
  const session = await getGoogleSession();

  if (!session) {
    const status: GoogleAuthStatus = {
      connected: false,
      scopes: [],
      hasCalendarRead: false,
      hasCalendarWrite: false,
      hasYoutubeRead: false,
      hasYoutubeWrite: false,
      configured,
    };
    return NextResponse.json(status);
  }

  const scopes = session.scope ? session.scope.split(" ") : [];
  const status: GoogleAuthStatus = {
    connected: true,
    email: session.email,
    name: session.name,
    scopes,
    hasCalendarRead:
      hasScope(session, "https://www.googleapis.com/auth/calendar.readonly") ||
      hasScope(session, "https://www.googleapis.com/auth/calendar.events"),
    hasCalendarWrite: hasScope(
      session,
      "https://www.googleapis.com/auth/calendar.events"
    ),
    hasYoutubeRead:
      hasScope(session, "https://www.googleapis.com/auth/youtube.readonly") ||
      hasScope(session, "https://www.googleapis.com/auth/youtube.force-ssl"),
    hasYoutubeWrite: hasScope(
      session,
      "https://www.googleapis.com/auth/youtube.force-ssl"
    ),
    configured,
  };

  return NextResponse.json(status);
}

export async function DELETE() {
  await clearGoogleSession();
  return NextResponse.json({ disconnected: true });
}
