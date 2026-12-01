import { NextRequest, NextResponse } from "next/server";
import { getGoogleSession, hasScope } from "@/lib/google-auth";
import {
  createCalendarEvent,
  fetchTodayCalendarEvents,
} from "@/lib/google-apis";

export async function GET(req: NextRequest) {
  const session = await getGoogleSession();
  if (!session) {
    return NextResponse.json(
      { error: "Google account not connected." },
      { status: 401 }
    );
  }

  const timeZone = req.nextUrl.searchParams.get("tz") || "Asia/Kolkata";
  try {
    const events = await fetchTodayCalendarEvents(
      session.access_token,
      timeZone
    );
    return NextResponse.json({ events });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load calendar events.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const session = await getGoogleSession();
  if (!session) {
    return NextResponse.json(
      { error: "Google account not connected." },
      { status: 401 }
    );
  }

  if (
    !hasScope(session, "https://www.googleapis.com/auth/calendar.events")
  ) {
    return NextResponse.json(
      {
        error: "Calendar write permission not granted yet.",
        needsWriteScope: true,
      },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      title: string;
      startIso: string;
      endIso: string;
      description?: string;
    };
    const created = await createCalendarEvent(session.access_token, body);
    return NextResponse.json({ created: true, ...created });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to create calendar event.",
      },
      { status: 500 }
    );
  }
}
