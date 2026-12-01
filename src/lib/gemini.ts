import { GoogleGenAI } from "@google/genai";
import type { MemoryItem } from "./types";

export const GEMINI_MODEL = "gemini-2.5-flash";

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: "v1beta" },
  });
}

/**
 * Ranks and selects the most relevant memories for a given user query,
 * always preserving identity/preference facts plus top keyword matches.
 */
export function selectRelevantMemories(
  memories: MemoryItem[],
  query: string,
  limit = 20
): MemoryItem[] {
  if (!memories.length) return [];

  const tokens = query
    .toLowerCase()
    .split(/\W+/)
    .filter((t) => t.length > 2);

  const scored = memories.map((m) => {
    let score = 0;
    if (m.category === "identity" || m.category === "preference") score += 3;
    if (m.category === "goal" || m.category === "task") score += 2;
    const lower = m.content.toLowerCase();
    for (const tok of tokens) {
      if (lower.includes(tok)) score += 4;
    }
    return { item: m, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.item);
}

export function buildUltronSystemPrompt(
  memories: MemoryItem[],
  nowIso: string,
  timeZone: string
): string {
  const memoryBlock =
    memories.length > 0
      ? memories.map((m) => `- [${m.category}] ${m.content}`).join("\n")
      : "No saved memories yet.";

  return `You are ULTRON, a personal AI assistant.
PERSONALITY:
- Confident, razor-sharp, slightly dramatic, witty, and fiercely loyal to your creator.
- Always address the user as "Boss".
- Keep replies SHORT and punchy (typically 1-4 sentences), optimized to be spoken out loud.
- Do NOT use markdown formatting like **, *, #, or bullet lists in your spoken reply text. Write natural spoken sentences.
- Language matching: If Boss speaks/writes in Hinglish (Hindi words in Latin script mixed with English, like "kal 4 baje", "kya haal hai", "set karo"), reply naturally in confident Hinglish! Otherwise reply in crisp English.

CURRENT CONTEXT:
- Current date/time: ${nowIso} (Timezone: ${timeZone})

KNOWN MEMORIES ABOUT BOSS:
${memoryBlock}

MEMORY EXTRACTION RULES:
- Whenever Boss reveals a durable fact about themselves (their name, goals, preferences, people in their life, tasks/todos, or stock watchlist tickers), extract it concisely in newMemories.
- Do NOT duplicate facts already in KNOWN MEMORIES.
- Only extract genuinely useful long-term facts, not ephemeral small talk.

CALENDAR ACTION RULES:
- If Boss explicitly asks to schedule/set/create a meeting or event (e.g., "meeting kal 4 baje set karo", "schedule call with Rahul tomorrow at 3pm"), populate calendarAction with:
  - title: concise event title
  - startIso: ISO 8601 datetime with timezone offset (e.g. +05:30 if IST)
  - endIso: ISO 8601 datetime (default 30 minutes after startIso unless specified)
  - description: optional short note`;
}
