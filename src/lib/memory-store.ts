import type { MemoryCategory, MemoryItem } from "./types";

const MEMORIES_KEY = "ultron_memories_v1";
const WATCHLIST_KEY = "ultron_watchlist_v1";

export const DEFAULT_WATCHLIST = [
  "NIFTY 50",
  "RELIANCE.NS",
  "TCS.NS",
  "NVDA",
  "AAPL",
];

function makeId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function loadMemories(): MemoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(MEMORIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMemories(items: MemoryItem[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(MEMORIES_KEY, JSON.stringify(items));
}

export function addMemoryItem(
  category: MemoryCategory,
  content: string
): MemoryItem[] {
  const existing = loadMemories();
  const clean = content.trim();
  if (!clean) return existing;

  // Deduplicate case-insensitively
  const duplicate = existing.some(
    (m) => m.content.toLowerCase() === clean.toLowerCase()
  );
  if (duplicate) return existing;

  const now = new Date().toISOString();
  const next: MemoryItem[] = [
    {
      id: makeId(),
      category,
      content: clean,
      createdAt: now,
      updatedAt: now,
    },
    ...existing,
  ];
  saveMemories(next);
  return next;
}

export function mergeExtractedMemories(
  extracted: { category: MemoryCategory; content: string }[]
): MemoryItem[] {
  let current = loadMemories();
  for (const item of extracted) {
    if (!item.content?.trim()) continue;
    const exists = current.some(
      (m) => m.content.toLowerCase() === item.content.trim().toLowerCase()
    );
    if (!exists) {
      const now = new Date().toISOString();
      current = [
        {
          id: makeId(),
          category: item.category,
          content: item.content.trim(),
          createdAt: now,
          updatedAt: now,
        },
        ...current,
      ];
    }
  }
  saveMemories(current);
  return current;
}

export function updateMemoryItem(
  id: string,
  updates: { category?: MemoryCategory; content?: string }
): MemoryItem[] {
  const existing = loadMemories();
  const now = new Date().toISOString();
  const next = existing.map((m) =>
    m.id === id
      ? {
          ...m,
          category: updates.category ?? m.category,
          content: updates.content !== undefined ? updates.content : m.content,
          updatedAt: now,
        }
      : m
  );
  saveMemories(next);
  return next;
}

export function deleteMemoryItem(id: string): MemoryItem[] {
  const next = loadMemories().filter((m) => m.id !== id);
  saveMemories(next);
  return next;
}

export function loadWatchlist(): string[] {
  if (typeof window === "undefined") return DEFAULT_WATCHLIST;
  try {
    const raw = localStorage.getItem(WATCHLIST_KEY);
    if (!raw) return DEFAULT_WATCHLIST;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : DEFAULT_WATCHLIST;
  } catch {
    return DEFAULT_WATCHLIST;
  }
}

export function saveWatchlist(tickers: string[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(WATCHLIST_KEY, JSON.stringify(tickers));
}
