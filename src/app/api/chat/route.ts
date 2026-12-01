import { NextRequest, NextResponse } from "next/server";
import { Type } from "@google/genai";
import {
  buildUltronSystemPrompt,
  GEMINI_MODEL,
  getGeminiClient,
  selectRelevantMemories,
} from "@/lib/gemini";
import { getGoogleSession, hasScope } from "@/lib/google-auth";
import { createCalendarEvent } from "@/lib/google-apis";
import type { CalendarActionDraft, MemoryItem } from "@/lib/types";

interface ChatRequestBody {
  message: string;
  history?: { role: "user" | "assistant"; text: string }[];
  memories?: MemoryItem[];
  timeZone?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ChatRequestBody;
    const userMessage = body.message?.trim();
    if (!userMessage) {
      return NextResponse.json(
        { error: "Message is required." },
        { status: 400 }
      );
    }

    const timeZone = body.timeZone || "Asia/Kolkata";
    const nowIso = new Date().toLocaleString("sv-SE", {
      timeZone,
      hour12: false,
    });

    const memories = Array.isArray(body.memories) ? body.memories : [];
    const relevantMemories = selectRelevantMemories(memories, userMessage, 20);
    const systemInstruction = buildUltronSystemPrompt(
      relevantMemories,
      nowIso,
      timeZone
    );

    const recentHistory = (body.history || []).slice(-10).map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.text }],
    }));

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        ...recentHistory,
        { role: "user", parts: [{ text: userMessage }] },
      ],
      config: {
        systemInstruction,
        temperature: 0.7,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description: "Ultron's short spoken reply to Boss.",
            },
            newMemories: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  category: {
                    type: Type.STRING,
                    enum: [
                      "identity",
                      "goal",
                      "preference",
                      "person",
                      "task",
                      "watchlist",
                    ],
                  },
                  content: { type: Type.STRING },
                },
                required: ["category", "content"],
              },
            },
            calendarAction: {
              type: Type.OBJECT,
              nullable: true,
              properties: {
                title: { type: Type.STRING },
                startIso: { type: Type.STRING },
                endIso: { type: Type.STRING },
                description: { type: Type.STRING },
              },
              required: ["title", "startIso", "endIso"],
            },
          },
          required: ["reply", "newMemories"],
        },
      },
    });

    const rawText = response.text || "{}";
    let parsed: {
      reply?: string;
      newMemories?: { category: MemoryItem["category"]; content: string }[];
      calendarAction?: CalendarActionDraft | null;
    } = {};

    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = { reply: rawText, newMemories: [] };
    }

    let replyText =
      parsed.reply || "Systems online, Boss. Say that again?";
    let calendarAction: CalendarActionDraft | undefined =
      parsed.calendarAction || undefined;

    // If Ultron detected a calendar scheduling request, try creating it if authorized
    if (calendarAction) {
      const session = await getGoogleSession();
      const canWrite = hasScope(
        session,
        "https://www.googleapis.com/auth/calendar.events"
      );

      if (session && canWrite) {
        try {
          const created = await createCalendarEvent(
            session.access_token,
            calendarAction
          );
          calendarAction = {
            ...calendarAction,
            created: true,
            htmlLink: created.htmlLink,
          };
        } catch (err) {
          calendarAction = {
            ...calendarAction,
            created: false,
            description:
              err instanceof Error ? err.message : "Failed to create event",
          };
        }
      } else {
        calendarAction = {
          ...calendarAction,
          created: false,
          needsWriteScope: true,
        };
        if (!session) {
          replyText +=
            " Connect your Google account below so I can lock this into your calendar.";
        } else {
          replyText +=
            " Tap Enable Calendar Write below so I can lock this into your calendar.";
        }
      }
    }

    return NextResponse.json({
      reply: replyText,
      newMemories: parsed.newMemories || [],
      calendarAction,
    });
  } catch (err) {
    console.error("Chat API error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Ultron encountered a neural core error.",
      },
      { status: 500 }
    );
  }
}
