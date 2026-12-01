"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  Calendar,
  Tv,
  Sparkles,
  Send,
  ShieldCheck,
  LogOut,
  RefreshCw,
} from "lucide-react";
import type {
  CalendarEventItem,
  GoogleAuthStatus,
  YouTubeDashboardData,
} from "@/lib/types";

interface GoogleWorkspaceModalProps {
  open: boolean;
  onClose: () => void;
  authStatus: GoogleAuthStatus | null;
  onRefreshAuth: () => void;
}

export function GoogleWorkspaceModal({
  open,
  onClose,
  authStatus,
  onRefreshAuth,
}: GoogleWorkspaceModalProps) {
  const [tab, setTab] = useState<"calendar" | "youtube">("calendar");
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [ytData, setYtData] = useState<YouTubeDashboardData | null>(null);
  const [ideas, setIdeas] = useState<{ title: string; hook: string }[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [postedMap, setPostedMap] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    if (!authStatus?.connected) return;
    setLoading(true);
    setError(null);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
      const [calRes, ytRes] = await Promise.all([
        fetch(`/api/calendar?tz=${encodeURIComponent(tz)}`),
        fetch("/api/youtube"),
      ]);
      if (calRes.ok) {
        const c = await calRes.json();
        setEvents(c.events || []);
      }
      if (ytRes.ok) {
        const y = await ytRes.json();
        setYtData(y);
      } else {
        const errY = await ytRes.json().catch(() => ({}));
        if (tab === "youtube" && errY.error) setError(errY.error);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Google data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && authStatus?.connected) {
      loadData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, authStatus?.connected]);

  if (!open) return null;

  const handleDisconnect = async () => {
    await fetch("/api/auth/google/status", { method: "DELETE" });
    onRefreshAuth();
    setEvents([]);
    setYtData(null);
  };

  const handleSuggestIdeas = async () => {
    if (!ytData) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/youtube", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "suggest_ideas",
          videos: ytData.videos.map((v) => ({
            title: v.title,
            viewCount: v.viewCount,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to suggest ideas");
      setIdeas(data.ideas || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Idea generation failed");
    } finally {
      setLoading(false);
    }
  };

  const handleDraftReply = async (commentId: string, author: string, text: string, videoTitle?: string) => {
    try {
      const res = await fetch("/api/youtube", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "draft_reply",
          comment: { author, text, videoTitle },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to draft reply");
      setDrafts((prev) => ({ ...prev, [commentId]: data.draft }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Draft failed");
    }
  };

  const handleApproveAndPost = async (commentId: string) => {
    const replyText = drafts[commentId];
    if (!replyText?.trim()) return;
    setError(null);
    try {
      const res = await fetch("/api/youtube", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "post_reply",
          parentId: commentId,
          replyText,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.needsWriteScope) {
          setError(
            "YouTube write permission is required to post replies. Click 'Enable Write Access' above."
          );
          return;
        }
        throw new Error(data.error || "Failed to post reply");
      }
      setPostedMap((prev) => ({ ...prev, [commentId]: true }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Post failed");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl border border-[#00f0ff]/35 bg-[#07080c] p-5 sm:p-6 shadow-[0_0_50px_rgba(0,240,255,0.15)]">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <p className="text-[11px] font-mono tracking-[0.2em] text-[#00f0ff]">
              GOOGLE COMMAND CENTER
            </p>
            <h2 className="text-lg font-semibold text-white">
              Calendar & YouTube Studio
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Auth Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3">
          {!authStatus?.configured ? (
            <p className="text-xs text-amber-300 font-mono">
              Set GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET in .env.local (or Vercel) to connect Google.
            </p>
          ) : !authStatus.connected ? (
            <div className="flex flex-wrap items-center justify-between w-full gap-3">
              <p className="text-xs text-slate-300">
                Sign in with Google (starts with read-only Calendar & YouTube scopes).
              </p>
              <a
                href="/api/auth/google?mode=readonly"
                className="rounded-lg border border-[#00f0ff]/60 bg-[#00f0ff]/15 px-3.5 py-1.5 text-xs font-medium text-[#00f0ff] hover:bg-[#00f0ff]/25"
              >
                Connect Google (Read-Only)
              </a>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between w-full gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>
                  Connected as{" "}
                  <strong className="text-white">
                    {authStatus.email || authStatus.name || "Boss"}
                  </strong>
                </span>
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono text-slate-400">
                  {authStatus.hasCalendarWrite && authStatus.hasYoutubeWrite
                    ? "READ + WRITE"
                    : "READ-ONLY"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {(!authStatus.hasCalendarWrite || !authStatus.hasYoutubeWrite) && (
                  <a
                    href="/api/auth/google?mode=write"
                    className="rounded-lg border border-[#ff3046]/50 bg-[#ff3046]/15 px-2.5 py-1 text-xs text-[#ff8a96] hover:bg-[#ff3046]/25"
                  >
                    Enable Write Access
                  </a>
                )}
                <button
                  type="button"
                  onClick={loadData}
                  className="rounded-lg border border-white/10 p-1.5 text-slate-300 hover:bg-white/10 cursor-pointer"
                  title="Refresh"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                </button>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Disconnect
                </button>
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-[#ff3046]/50 bg-[#ff3046]/10 px-3 py-2 text-xs text-[#ff8a96]">
            {error}
          </div>
        )}

        {authStatus?.connected && (
          <>
            <div className="mt-4 flex gap-2 border-b border-white/10 pb-2">
              <button
                type="button"
                onClick={() => setTab("calendar")}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  tab === "calendar"
                    ? "bg-[#00f0ff]/15 text-[#00f0ff] border border-[#00f0ff]/40"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Calendar className="w-4 h-4" />
                Today&apos;s Calendar ({events.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("youtube")}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  tab === "youtube"
                    ? "bg-[#ff3046]/15 text-[#ff8a96] border border-[#ff3046]/40"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Tv className="w-4 h-4" />
                YouTube Studio
              </button>
            </div>

            {tab === "calendar" ? (
              <div className="mt-4 space-y-2.5">
                {events.length === 0 ? (
                  <p className="text-sm text-slate-400 py-6 text-center">
                    No events scheduled for today. Ask Ultron: &quot;meeting kal 4 baje set karo&quot;.
                  </p>
                ) : (
                  events.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-xl border border-white/10 bg-white/[0.03] p-3 flex items-center justify-between"
                    >
                      <div>
                        <p className="text-sm font-medium text-white">
                          {ev.summary}
                        </p>
                        <p className="text-xs font-mono text-slate-400">
                          {ev.start.includes("T")
                            ? new Date(ev.start).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : "All Day"}
                          {ev.location ? ` · ${ev.location}` : ""}
                        </p>
                      </div>
                      {ev.htmlLink && (
                        <a
                          href={ev.htmlLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-[#00f0ff] hover:underline"
                        >
                          Open
                        </a>
                      )}
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="mt-4 space-y-5">
                {ytData ? (
                  <>
                    {/* Channel Stats */}
                    <div className="grid grid-cols-3 gap-3">
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-center">
                        <p className="text-xs text-slate-400">Subscribers</p>
                        <p className="text-lg font-bold text-white">
                          {Number(
                            ytData.channel.subscriberCount
                          ).toLocaleString()}
                        </p>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-center">
                        <p className="text-xs text-slate-400">Total Views</p>
                        <p className="text-lg font-bold text-white">
                          {Number(ytData.channel.viewCount).toLocaleString()}
                        </p>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-center">
                        <p className="text-xs text-slate-400">Videos</p>
                        <p className="text-lg font-bold text-white">
                          {Number(ytData.channel.videoCount).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    {/* Video Ideas Generator */}
                    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-mono text-[#00f0ff]">
                          VIDEO IDEAS & TITLES
                        </span>
                        <button
                          type="button"
                          onClick={handleSuggestIdeas}
                          disabled={loading}
                          className="flex items-center gap-1.5 rounded-lg border border-[#ff3046]/50 bg-[#ff3046]/15 px-3 py-1 text-xs text-[#ff8a96] hover:bg-[#ff3046]/25 cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          Suggest Ideas
                        </button>
                      </div>
                      {ideas.length > 0 && (
                        <div className="space-y-2 mt-2">
                          {ideas.map((idea, i) => (
                            <div
                              key={i}
                              className="rounded-lg border border-white/10 bg-black/50 p-2.5"
                            >
                              <p className="text-sm font-medium text-white">
                                {idea.title}
                              </p>
                              <p className="text-xs text-slate-400 mt-0.5">
                                {idea.hook}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Latest Videos */}
                    <div>
                      <h3 className="text-xs font-mono text-slate-400 mb-2">
                        LATEST VIDEOS
                      </h3>
                      <div className="grid sm:grid-cols-2 gap-2.5">
                        {ytData.videos.map((v) => (
                          <div
                            key={v.id}
                            className="rounded-xl border border-white/10 bg-white/[0.03] p-3"
                          >
                            <p className="text-sm font-medium text-white line-clamp-1">
                              {v.title}
                            </p>
                            <p className="text-xs font-mono text-slate-400 mt-1">
                              {Number(v.viewCount).toLocaleString()} views ·{" "}
                              {Number(v.likeCount).toLocaleString()} likes
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Top Comments + Draft & Approve Reply */}
                    <div>
                      <h3 className="text-xs font-mono text-slate-400 mb-2">
                        TOP COMMENTS (APPROVE BEFORE POSTING)
                      </h3>
                      <div className="space-y-3">
                        {ytData.comments.map((c) => (
                          <div
                            key={c.id}
                            className="rounded-xl border border-white/10 bg-white/[0.03] p-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-medium text-[#00f0ff]">
                                {c.author}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleDraftReply(
                                    c.id,
                                    c.author,
                                    c.text,
                                    c.videoTitle
                                  )
                                }
                                className="text-xs text-[#ff8a96] hover:underline cursor-pointer"
                              >
                                Draft Reply
                              </button>
                            </div>
                            <p className="text-xs text-slate-300 mt-1">
                              {c.text}
                            </p>

                            {drafts[c.id] !== undefined && (
                              <div className="mt-2.5 space-y-2">
                                <textarea
                                  rows={2}
                                  value={drafts[c.id]}
                                  onChange={(e) =>
                                    setDrafts((prev) => ({
                                      ...prev,
                                      [c.id]: e.target.value,
                                    }))
                                  }
                                  className="w-full rounded-lg border border-white/15 bg-black/70 p-2 text-xs text-white focus:border-[#00f0ff] focus:outline-none"
                                />
                                <div className="flex justify-end">
                                  {postedMap[c.id] ? (
                                    <span className="text-xs font-mono text-emerald-400">
                                      Posted!
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleApproveAndPost(c.id)}
                                      className="flex items-center gap-1.5 rounded-lg bg-[#ff3046] px-3 py-1 text-xs font-medium text-white hover:bg-[#e02438] cursor-pointer"
                                    >
                                      <Send className="w-3 h-3" />
                                      Approve & Post
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-slate-400 py-6 text-center">
                    {loading
                      ? "Loading YouTube Studio data..."
                      : "No YouTube channel data loaded."}
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
