"use client";

import React, { useState } from "react";
import {
  X,
  Volume2,
  Calendar,
  Tv,
  TrendingUp,
  Plus,
  RefreshCw,
  ExternalLink,
} from "lucide-react";
import type { MorningBriefData } from "@/lib/types";

interface MorningBriefModalProps {
  open: boolean;
  onClose: () => void;
  brief: MorningBriefData | null;
  loading: boolean;
  watchlist: string[];
  onUpdateWatchlist: (next: string[]) => void;
  onRegenerate: (tickers: string[]) => void;
  onSpeak: (text: string) => void;
}

export function MorningBriefModal({
  open,
  onClose,
  brief,
  loading,
  watchlist,
  onUpdateWatchlist,
  onRegenerate,
  onSpeak,
}: MorningBriefModalProps) {
  const [newTicker, setNewTicker] = useState("");

  if (!open) return null;

  const handleAddTicker = (e: React.FormEvent) => {
    e.preventDefault();
    const t = newTicker.trim().toUpperCase();
    if (!t || watchlist.includes(t)) return;
    const next = [...watchlist, t];
    onUpdateWatchlist(next);
    setNewTicker("");
  };

  const handleRemoveTicker = (ticker: string) => {
    const next = watchlist.filter((w) => w !== ticker);
    onUpdateWatchlist(next);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border border-[#ff3046]/40 bg-[#07080c] p-5 sm:p-6 shadow-[0_0_50px_rgba(255,48,70,0.2)]">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <p className="text-[11px] font-mono tracking-[0.2em] text-[#00f0ff]">
              PRE-MARKET INTELLIGENCE
            </p>
            <h2 className="text-lg font-semibold text-white">
              {brief?.greeting || "Morning Brief"}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {brief && (
              <button
                type="button"
                onClick={() => onSpeak(brief.spokenSummary)}
                className="flex items-center gap-1.5 rounded-lg border border-[#ff3046]/50 bg-[#ff3046]/15 px-3 py-1.5 text-xs font-medium text-[#ff8a96] hover:bg-[#ff3046]/25 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                Speak Brief
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Watchlist Editor */}
        <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.02] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="text-xs font-mono text-slate-400 uppercase tracking-wider">
              Stock Watchlist
            </span>
            <button
              type="button"
              disabled={loading}
              onClick={() => onRegenerate(watchlist)}
              className="flex items-center gap-1.5 text-xs text-[#00f0ff] hover:underline disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Refresh Brief
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 mb-2.5">
            {watchlist.map((ticker) => (
              <span
                key={ticker}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#00f0ff]/30 bg-[#00f0ff]/10 px-2.5 py-0.5 text-xs font-mono text-[#00f0ff]"
              >
                {ticker}
                <button
                  type="button"
                  onClick={() => handleRemoveTicker(ticker)}
                  className="hover:text-white cursor-pointer"
                  aria-label={`Remove ${ticker}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <form onSubmit={handleAddTicker} className="flex gap-2">
            <input
              type="text"
              value={newTicker}
              onChange={(e) => setNewTicker(e.target.value)}
              placeholder="Add ticker (e.g. TATAMOTORS.NS, MSFT)"
              className="flex-1 rounded-lg border border-white/10 bg-black/60 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-[#00f0ff]/60 focus:outline-none"
            />
            <button
              type="submit"
              className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white hover:bg-white/10 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </form>
        </div>

        {loading ? (
          <div className="py-12 text-center">
            <div className="mx-auto w-8 h-8 rounded-full border-2 border-[#ff3046] border-t-transparent animate-spin" />
            <p className="mt-3 text-sm text-slate-400 font-mono">
              Gathering Calendar, YouTube & live market intel...
            </p>
          </div>
        ) : brief ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
              <div className="flex items-center gap-2 text-xs font-mono text-[#00f0ff] mb-1.5">
                <Calendar className="w-4 h-4" />
                TODAY&apos;S CALENDAR
              </div>
              <p className="text-sm text-slate-200 leading-relaxed">
                {brief.calendarSummary}
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
              <div className="flex items-center gap-2 text-xs font-mono text-[#ff3046] mb-1.5">
                <Tv className="w-4 h-4" />
                YOUTUBE TELEMETRY
              </div>
              <p className="text-sm text-slate-200 leading-relaxed">
                {brief.youtubeSummary}
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
              <div className="flex items-center gap-2 text-xs font-mono text-emerald-400 mb-1.5">
                <TrendingUp className="w-4 h-4" />
                WATCHLIST & MARKET BRIEF (GOOGLE SEARCH GROUNDED)
              </div>
              <div className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
                {brief.marketBrief}
              </div>

              {brief.sources && brief.sources.length > 0 && (
                <div className="mt-3 pt-2.5 border-t border-white/10 flex flex-wrap gap-2">
                  {brief.sources.map((s, idx) => (
                    <a
                      key={idx}
                      href={s.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-black/50 px-2 py-1 text-[11px] text-slate-400 hover:text-[#00f0ff]"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span className="truncate max-w-[180px]">{s.title}</span>
                    </a>
                  ))}
                </div>
              )}

              <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-mono text-amber-300">
                {brief.disclaimer}
              </p>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
