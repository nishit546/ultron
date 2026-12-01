import { NextRequest, NextResponse } from "next/server";
import { Type } from "@google/genai";
import { GEMINI_MODEL, getGeminiClient } from "@/lib/gemini";
import { getGoogleSession, hasScope } from "@/lib/google-auth";
import {
  fetchYouTubeDashboard,
  postYouTubeCommentReply,
} from "@/lib/google-apis";

export async function GET() {
  const session = await getGoogleSession();
  if (!session) {
    return NextResponse.json(
      { error: "Google account not connected." },
      { status: 401 }
    );
  }

  try {
    const dashboard = await fetchYouTubeDashboard(session.access_token);
    return NextResponse.json(dashboard);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load YouTube data.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    action: "suggest_ideas" | "draft_reply" | "post_reply";
    videos?: { title: string; viewCount: string }[];
    comment?: { author: string; text: string; videoTitle?: string };
    parentId?: string;
    replyText?: string;
  };

  if (body.action === "suggest_ideas") {
    try {
      const ai = getGeminiClient();
      const videoList = (body.videos || [])
        .map((v) => `- "${v.title}" (${v.viewCount} views)`)
        .join("\n");

      const res = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Based on these recent YouTube videos from Boss's channel:\n${
          videoList || "No recent videos listed."
        }\n\nSuggest 4 high-CTR next video ideas with punchy titles and a 1-sentence hook for each.`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              ideas: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    hook: { type: Type.STRING },
                  },
                  required: ["title", "hook"],
                },
              },
            },
            required: ["ideas"],
          },
        },
      });
      const parsed = JSON.parse(res.text || '{"ideas":[]}');
      return NextResponse.json(parsed);
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error ? err.message : "Failed to generate ideas.",
        },
        { status: 500 }
      );
    }
  }

  if (body.action === "draft_reply") {
    try {
      const ai = getGeminiClient();
      const c = body.comment;
      const res = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Draft a friendly, authentic YouTube creator reply (1-2 sentences, match language English/Hinglish if the comment uses Hinglish) to this viewer comment on video "${
          c?.videoTitle || ""
        }":\nAuthor: ${c?.author}\nComment: "${c?.text}"\n\nReturn only the reply text.`,
      });
      return NextResponse.json({ draft: (res.text || "").trim() });
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error ? err.message : "Failed to draft reply.",
        },
        { status: 500 }
      );
    }
  }

  if (body.action === "post_reply") {
    const session = await getGoogleSession();
    if (!session) {
      return NextResponse.json(
        { error: "Google account not connected." },
        { status: 401 }
      );
    }
    if (
      !hasScope(session, "https://www.googleapis.com/auth/youtube.force-ssl")
    ) {
      return NextResponse.json(
        {
          error: "YouTube comment write permission not granted yet.",
          needsWriteScope: true,
        },
        { status: 403 }
      );
    }
    if (!body.parentId || !body.replyText?.trim()) {
      return NextResponse.json(
        { error: "parentId and replyText are required." },
        { status: 400 }
      );
    }
    try {
      const posted = await postYouTubeCommentReply(
        session.access_token,
        body.parentId,
        body.replyText.trim()
      );
      return NextResponse.json({ posted: true, id: posted.id });
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error ? err.message : "Failed to post YouTube reply.",
        },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({ error: "Invalid action." }, { status: 400 });
}
