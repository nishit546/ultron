"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Brain,
  Plus,
  Trash2,
  Pencil,
  Check,
  X,
} from "lucide-react";
import type { MemoryCategory, MemoryItem } from "@/lib/types";
import {
  addMemoryItem,
  deleteMemoryItem,
  loadMemories,
  updateMemoryItem,
} from "@/lib/memory-store";

const CATEGORIES: { value: MemoryCategory; label: string }[] = [
  { value: "identity", label: "Identity" },
  { value: "goal", label: "Goals" },
  { value: "preference", label: "Preferences" },
  { value: "person", label: "People" },
  { value: "task", label: "Tasks" },
  { value: "watchlist", label: "Watchlist" },
  { value: "meeting_summary", label: "Meetings" },
];

export default function MemoryPage() {
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [filter, setFilter] = useState<MemoryCategory | "all">("all");
  const [newCategory, setNewCategory] = useState<MemoryCategory>("identity");
  const [newContent, setNewContent] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [editCategory, setEditCategory] = useState<MemoryCategory>("identity");

  useEffect(() => {
    setMemories(loadMemories());
  }, []);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContent.trim()) return;
    setMemories(addMemoryItem(newCategory, newContent));
    setNewContent("");
  };

  const handleDelete = (id: string) => {
    setMemories(deleteMemoryItem(id));
  };

  const startEdit = (item: MemoryItem) => {
    setEditingId(item.id);
    setEditContent(item.content);
    setEditCategory(item.category);
  };

  const saveEdit = (id: string) => {
    if (!editContent.trim()) return;
    setMemories(
      updateMemoryItem(id, {
        category: editCategory,
        content: editContent.trim(),
      })
    );
    setEditingId(null);
  };

  const visible =
    filter === "all"
      ? memories
      : memories.filter((m) => m.category === filter);

  return (
    <main className="min-h-screen max-w-4xl w-full mx-auto px-4 py-6 sm:py-8">
      <header className="flex items-center justify-between border-b border-white/10 pb-4">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 hover:border-[#00f0ff]/50 hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <p className="text-[11px] font-mono tracking-[0.2em] text-[#00f0ff]">
              NEURAL MEMORY BANK
            </p>
            <h1 className="text-xl font-bold text-white flex items-center gap-2">
              <Brain className="w-5 h-5 text-[#ff3046]" />
              ULTRON Memory ({memories.length})
            </h1>
          </div>
        </div>
      </header>

      {/* Add new memory */}
      <form
        onSubmit={handleAdd}
        className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4 flex flex-col sm:flex-row gap-2.5"
      >
        <select
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
          className="rounded-xl border border-white/15 bg-black px-3 py-2 text-xs font-mono text-slate-200 focus:border-[#00f0ff] focus:outline-none"
        >
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={newContent}
          onChange={(e) => setNewContent(e.target.value)}
          placeholder="Add a fact, goal, person, preference, or task for Ultron to remember..."
          className="flex-1 rounded-xl border border-white/15 bg-black/80 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#ff3046] focus:outline-none"
        />
        <button
          type="submit"
          className="flex items-center justify-center gap-1.5 rounded-xl bg-[#ff3046] px-4 py-2 text-xs font-semibold text-white hover:bg-[#e02438] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Save Memory
        </button>
      </form>

      {/* Category Filter */}
      <div className="mt-4 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`rounded-full px-3 py-1 text-xs font-mono cursor-pointer ${
            filter === "all"
              ? "bg-[#ff3046]/20 border border-[#ff3046]/60 text-[#ff8a96]"
              : "border border-white/10 text-slate-400 hover:text-white"
          }`}
        >
          All ({memories.length})
        </button>
        {CATEGORIES.map((c) => {
          const count = memories.filter((m) => m.category === c.value).length;
          return (
            <button
              key={c.value}
              type="button"
              onClick={() => setFilter(c.value)}
              className={`rounded-full px-3 py-1 text-xs font-mono cursor-pointer ${
                filter === c.value
                  ? "bg-[#00f0ff]/15 border border-[#00f0ff]/60 text-[#00f0ff]"
                  : "border border-white/10 text-slate-400 hover:text-white"
              }`}
            >
              {c.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Memory List */}
      <div className="mt-5 space-y-2.5">
        {visible.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-8 text-center">
            <p className="text-sm text-slate-400">
              No memories in this category yet. Talk to Ultron and it will
              automatically remember key facts about you, Boss.
            </p>
          </div>
        ) : (
          visible.map((m) => (
            <div
              key={m.id}
              className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              {editingId === m.id ? (
                <div className="flex-1 flex flex-col sm:flex-row gap-2">
                  <select
                    value={editCategory}
                    onChange={(e) =>
                      setEditCategory(e.target.value as MemoryCategory)
                    }
                    className="rounded-lg border border-white/15 bg-black px-2.5 py-1.5 text-xs font-mono text-slate-200"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="flex-1 rounded-lg border border-[#00f0ff]/50 bg-black px-3 py-1.5 text-sm text-white focus:outline-none"
                  />
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => saveEdit(m.id)}
                      className="rounded-lg bg-emerald-500/20 border border-emerald-500/50 p-1.5 text-emerald-300 hover:bg-emerald-500/30 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-lg bg-white/5 border border-white/10 p-1.5 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="space-y-1">
                    <span className="inline-block rounded-md border border-[#00f0ff]/30 bg-[#00f0ff]/10 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider text-[#00f0ff]">
                      {m.category.replace("_", " ")}
                    </span>
                    <p className="text-sm text-slate-100 whitespace-pre-wrap">
                      {m.content}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(m)}
                      className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:border-[#00f0ff]/50 hover:text-[#00f0ff] cursor-pointer"
                      aria-label="Edit memory"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(m.id)}
                      className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:border-[#ff3046]/50 hover:text-[#ff3046] cursor-pointer"
                      aria-label="Delete memory"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))
        )}
      </div>
    </main>
  );
}
