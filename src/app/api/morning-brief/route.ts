import { NextRequest, NextResponse } from "next/server";
import { GEMINI_MODEL, getGeminiClient } from "@/lib/gemini";
import { getGoogleSession } from "@/lib/google-auth";
import {
  fetchTodayCalendarEvents,
  fetchYouTubeDashboard,
} from "@/lib/google-apis";
import type { MorningBriefData } from "@/lib/types";

const DISCLAIMER = "General info, not investment advice.";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      watchlist?: string[];
      timeZone?: string;
    };

    const watchlist =
      Array.isArray(body.watchlist) && body.watchlist.length > 0
        ? body.watchlist
        : ["NIFTY 50", "RELIANCE", "TCS", "NVDA", "AAPL"];

    const timeZone = body.timeZone || "Asia/Kolkata";
    const session = await getGoogleSession();

    let calendarSummary =
      "Google Calendar not connected — connect Google to see today's meetings.";
    let youtubeSummary =
      "YouTube not connected — connect Google to see channel metrics.";

    if (session) {
      const [calResult, ytResult] = await Promise.allSettled([
        fetchTodayCalendarEvents(session.access_token, timeZone),
        fetchYouTubeDashboard(session.access_token),
      ]);

      if (calResult.status === "fulfilled") {
        const events = calResult.value;
        if (events.length === 0) {
          calendarSummary = "No meetings scheduled for today. Clear runway.";
        } else {
          calendarSummary = events
            .map((e) => {
              const t = e.start.includes("T")
                ? new Date(e.start).toLocaleTimeString("en-IN", {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone,
                  })
                : "All day";
              return `${t}: ${e.summary}`;
            })
            .join(" | ");
        }
      }

      if (ytResult.status === "fulfilled") {
        const ch = ytResult.value.channel;
        const latest = ytResult.value.videos[0];
        youtubeSummary = `${ch.title}: ${Number(
          ch.subscriberCount
        ).toLocaleString()} subs, ${Number(
          ch.viewCount
        ).toLocaleString()} total views.${
          latest
            ? ` Latest: "${latest.title}" (${Number(
                latest.viewCount
              ).toLocaleString()} views).`
            : ""
        }`;
      }
    }

    // Use Gemini 2.5 Flash with Google Search grounding for live market/news brief
    const ai = getGeminiClient();
    const todayStr = new Date().toLocaleDateString("en-IN", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      timeZone,
    });

    const marketRes = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Today is ${todayStr}. Give Boss a concise pre-market / morning brief on these watchlist tickers: ${watchlist.join(
        ", "
      )}.
Summarize key overnight/latest price action, catalysts, or news in 4-6 crisp bullet points. Keep it factual, concise, and end with "${DISCLAIMER}".`,
      config: {
        tools: [{ googleSearch: {} }],
        temperature: 0.3,
      },
    });

    const marketBrief = (marketRes.text || "Market data unavailable.").trim();

    // Extract grounding sources if available
    const groundingChunks =
      marketRes.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const sources = groundingChunks
      .map((c: { web?: { title?: string; uri?: string } }) =>
        c.web?.uri
          ? { title: c.web.title || c.web.uri, uri: c.web.uri }
          : null
      )
      .filter(Boolean)
      .slice(0, 5) as { title: string; uri: string }[];

    // Generate short spoken summary for ElevenLabs
    const spokenRes = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `You are ULTRON. Summarize this Morning Brief for Boss in 3-4 short spoken sentences (no markdown).
Calendar: ${calendarSummary}
YouTube: ${youtubeSummary}
Market highlights: ${marketBrief.slice(0, 800)}
End by saying: "${DISCLAIMER}"`,
    });

    const payload: MorningBriefData = {
      greeting: `Morning Brief — ${todayStr}`,
      calendarSummary,
      youtubeSummary,
      marketBrief: marketBrief.includes(DISCLAIMER)
        ? marketBrief
        : `${marketBrief}\n\n${DISCLAIMER}`,
      spokenSummary:
        spokenRes.text?.trim() ||
        `Good morning Boss. Your brief is ready on screen. ${DISCLAIMER}`,
      disclaimer: DISCLAIMER,
      sources,
      generatedAt: new Date().toISOString(),
    };

    return NextResponse.json(payload);
  } catch (err) {
    console.error("Morning Brief error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to generate Morning Brief.",
      },
      { status: 500 }
    );
  }
}
