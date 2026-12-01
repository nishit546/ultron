import { NextRequest, NextResponse } from "next/server";
import { Type } from "@google/genai";
import { GEMINI_MODEL, getGeminiClient } from "@/lib/gemini";

export async function POST(req: NextRequest) {
  try {
    const { transcript } = (await req.json()) as { transcript?: string };
    const clean = transcript?.trim();
    if (!clean) {
      return NextResponse.json(
        { error: "Meeting transcript is empty." },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();
    const res = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `You are ULTRON summarizing a live meeting transcript for Boss.
Transcript:
"""
${clean}
"""

Produce:
1. A crisp executive summary (2-4 sentences).
2. Clear action items (with owner/deadline if mentioned).
3. A short 1-2 sentence spoken debrief addressing Boss.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            summary: { type: Type.STRING },
            actionItems: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            spokenDebrief: { type: Type.STRING },
          },
          required: ["title", "summary", "actionItems", "spokenDebrief"],
        },
      },
    });

    const parsed = JSON.parse(res.text || "{}");
    return NextResponse.json(parsed);
  } catch (err) {
    console.error("Meeting summarize error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to summarize meeting.",
      },
      { status: 500 }
    );
  }
}
