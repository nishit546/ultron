"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Mic,
  MicOff,
  Sun,
  Radio,
  Brain,
  Calendar,
  Send,
  VolumeX,
  Ear,
  CheckCircle2,
  ExternalLink,
  Square,
} from "lucide-react";
import { UltronCore, type CoreState } from "@/components/UltronCore";
import { MorningBriefModal } from "@/components/MorningBriefModal";
import { GoogleWorkspaceModal } from "@/components/GoogleWorkspaceModal";
import { useUltronVoice } from "@/hooks/useUltronVoice";
import {
  addMemoryItem,
  loadMemories,
  loadWatchlist,
  mergeExtractedMemories,
  saveWatchlist,
} from "@/lib/memory-store";
import type {
  ChatMessage,
  GoogleAuthStatus,
  MemoryItem,
  MorningBriefData,
} from "@/lib/types";

export default function HomePage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [authStatus, setAuthStatus] = useState<GoogleAuthStatus | null>(null);

  // Modals
  const [briefOpen, setBriefOpen] = useState(false);
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefData, setBriefData] = useState<MorningBriefData | null>(null);
  const [googleOpen, setGoogleOpen] = useState(false);
  const [meetingSaving, setMeetingSaving] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/google/status", { cache: "no-store" });
      if (res.ok) {
        setAuthStatus(await res.json());
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    setMemories(loadMemories());
    setWatchlist(loadWatchlist());
    refreshAuth();
  }, [refreshAuth]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessageToUltron = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean) return;

      const userMsg: ChatMessage = {
        id: `${Date.now()}-u`,
        role: "user",
        text: clean,
        timestamp: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, userMsg]);
      setIsThinking(true);

      try {
        const currentMemories = loadMemories();
        const timeZone =
          Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";

        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: clean,
            history: messages.slice(-10).map((m) => ({
              role: m.role,
              text: m.text,
            })),
            memories: currentMemories,
            timeZone,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Ultron failed to respond.");
        }

        if (Array.isArray(data.newMemories) && data.newMemories.length > 0) {
          const updated = mergeExtractedMemories(data.newMemories);
          setMemories(updated);
        }

        const assistantMsg: ChatMessage = {
          id: `${Date.now()}-a`,
          role: "assistant",
          text: data.reply,
          timestamp: new Date().toISOString(),
          calendarAction: data.calendarAction,
        };

        setMessages((prev) => [...prev, assistantMsg]);
        setIsThinking(false);
        await speak(data.reply);
      } catch (err) {
        setIsThinking(false);
        const errText =
          err instanceof Error ? err.message : "Neural core error, Boss.";
        setMessages((prev) => [
          ...prev,
          {
            id: `${Date.now()}-err`,
            role: "assistant",
            text: errText,
            timestamp: new Date().toISOString(),
          },
        ]);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [messages]
  );

  const {
    speechSupported,
    isListening,
    isSpeaking,
    isMeetingActive,
    wakeWordEnabled,
    interimText,
    meetingTranscript,
    audioLevel,
    voiceError,
    startListening,
    stopListening,
    toggleWakeWord,
    startMeetingMode,
    stopMeetingMode,
    speak,
    stopAudio,
  } = useUltronVoice({
    onFinalCommand: (transcript) => {
      sendMessageToUltron(transcript);
    },
  });

  const coreState: CoreState = isMeetingActive
    ? "meeting"
    : isListening
    ? "listening"
    : isThinking
    ? "thinking"
    : isSpeaking
    ? "speaking"
    : "idle";

  const handleMicToggle = () => {
    if (isSpeaking) {
      stopAudio();
      return;
    }
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isThinking) return;
    const val = input;
    setInput("");
    sendMessageToUltron(val);
  };

  const handleMorningBrief = async (tickers = watchlist) => {
    setBriefOpen(true);
    setBriefLoading(true);
    try {
      const tz =
        Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
      const res = await fetch("/api/morning-brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ watchlist: tickers, timeZone: tz }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Morning Brief failed");
      setBriefData(data);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-brief-err`,
          role: "assistant",
          text:
            err instanceof Error ? err.message : "Morning Brief unavailable.",
          timestamp: new Date().toISOString(),
        },
      ]);
      setBriefOpen(false);
    } finally {
      setBriefLoading(false);
    }
  };

  const handleUpdateWatchlist = (next: string[]) => {
    setWatchlist(next);
    saveWatchlist(next);
  };

  const handleStopAndSummarizeMeeting = async () => {
    stopMeetingMode();
    const transcript = meetingTranscript.trim();
    if (!transcript) return;

    setMeetingSaving(true);
    try {
      const res = await fetch("/api/meeting/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Meeting summary failed");

      const actionList = Array.isArray(data.actionItems)
        ? data.actionItems.map((a: string) => `• ${a}`).join("\n")
        : "";
      const summaryBlock = `${data.title || "Meeting Summary"}\n${
        data.summary
      }${actionList ? `\nAction Items:\n${actionList}` : ""}`;

      const updatedMemories = addMemoryItem("meeting_summary", summaryBlock);
      setMemories(updatedMemories);

      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-mtg`,
          role: "assistant",
          text: `Meeting saved to Memory, Boss.\n\n${summaryBlock}`,
          timestamp: new Date().toISOString(),
        },
      ]);

      if (data.spokenDebrief) {
        await speak(data.spokenDebrief);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-mtg-err`,
          role: "assistant",
          text:
            err instanceof Error
              ? err.message
              : "Could not summarize meeting.",
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setMeetingSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col max-w-4xl w-full mx-auto px-4 pt-4 pb-6">
      {/* Top HUD Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-3 h-3 rounded-full bg-[#ff3046] shadow-[0_0_12px_#ff3046]" />
          <span className="font-mono text-sm font-bold tracking-[0.25em] text-white">
            ULTRON
          </span>
          <span className="hidden sm:inline-block rounded-full border border-[#00f0ff]/30 bg-[#00f0ff]/10 px-2 py-0.5 text-[10px] font-mono text-[#00f0ff]">
            GEMINI 2.5
          </span>
        </div>

        <nav className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleWakeWord}
            disabled={!speechSupported}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-mono transition cursor-pointer ${
              wakeWordEnabled
                ? "border-[#00f0ff] bg-[#00f0ff]/15 text-[#00f0ff] glow-cyan"
                : "border-white/15 bg-white/5 text-slate-400 hover:text-white"
            }`}
            title='Listen for "Hey Ultron" while app is open'
          >
            <Ear className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Hey Ultron:</span>
            {wakeWordEnabled ? "ON" : "OFF"}
          </button>

          <button
            type="button"
            onClick={() => setGoogleOpen(true)}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-mono transition cursor-pointer ${
              authStatus?.connected
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : "border-white/15 bg-white/5 text-slate-300 hover:border-[#00f0ff]/50"
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {authStatus?.connected ? "Google Linked" : "Connect Google"}
            </span>
          </button>

          <Link
            href="/memory"
            className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-mono text-slate-200 hover:border-[#ff3046]/60 hover:text-white"
          >
            <Brain className="w-3.5 h-3.5 text-[#ff3046]" />
            <span>Memory</span>
            <span className="rounded-full bg-[#ff3046]/25 px-1.5 text-[10px] text-[#ff8a96]">
              {memories.length}
            </span>
          </Link>
        </nav>
      </header>

      {/* Center Ultron Core + Big Mic + Action Pills */}
      <section className="py-5 sm:py-7 flex flex-col items-center justify-center">
        <UltronCore
          state={coreState}
          audioLevel={audioLevel}
          onClick={handleMicToggle}
        />

        {/* Live Interim Transcript */}
        {(interimText || voiceError) && (
          <div className="mt-3 max-w-md text-center px-4">
            {interimText && (
              <p className="text-sm text-[#00f0ff] font-mono animate-pulse">
                &ldquo;{interimText}&rdquo;
              </p>
            )}
            {voiceError && (
              <p className="text-xs text-[#ff8a96] mt-1">{voiceError}</p>
            )}
          </div>
        )}

        {/* Big Mic Button + Controls */}
        <div className="mt-5 flex items-center gap-4">
          <button
            type="button"
            onClick={handleMicToggle}
            className={`relative flex items-center justify-center w-16 h-16 rounded-full border-2 transition-all cursor-pointer ${
              isListening
                ? "border-[#00f0ff] bg-[#00f0ff]/20 text-[#00f0ff] shadow-[0_0_30px_rgba(0,240,255,0.5)] scale-105"
                : "border-[#ff3046] bg-[#ff3046]/20 text-white glow-red hover:bg-[#ff3046]/35 hover:scale-105"
            }`}
            aria-label={isListening ? "Stop listening" : "Talk to Ultron"}
          >
            {isListening ? (
              <MicOff className="w-7 h-7" />
            ) : (
              <Mic className="w-7 h-7" />
            )}
          </button>

          {isSpeaking && (
            <button
              type="button"
              onClick={stopAudio}
              className="flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-mono text-slate-200 hover:bg-white/20 cursor-pointer"
            >
              <VolumeX className="w-4 h-4 text-[#ff3046]" />
              Mute
            </button>
          )}
        </div>

        {/* One-Tap Feature Bar */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => handleMorningBrief(watchlist)}
            className="flex items-center gap-2 rounded-xl border border-[#00f0ff]/35 bg-[#00f0ff]/10 px-3.5 py-2 text-xs font-medium text-[#00f0ff] hover:bg-[#00f0ff]/20 cursor-pointer"
          >
            <Sun className="w-4 h-4" />
            Morning Brief
          </button>

          {!isMeetingActive ? (
            <button
              type="button"
              onClick={startMeetingMode}
              disabled={meetingSaving}
              className="flex items-center gap-2 rounded-xl border border-[#ff3046]/40 bg-[#ff3046]/10 px-3.5 py-2 text-xs font-medium text-[#ff8a96] hover:bg-[#ff3046]/20 cursor-pointer"
            >
              <Radio className="w-4 h-4" />
              {meetingSaving ? "Summarizing..." : "Meeting Mode"}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStopAndSummarizeMeeting}
              className="flex items-center gap-2 rounded-xl border border-[#ff3046] bg-[#ff3046] px-3.5 py-2 text-xs font-semibold text-white animate-pulse cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Stop & Summarize Meeting
            </button>
          )}

          <button
            type="button"
            onClick={() => setGoogleOpen(true)}
            className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-white/30 cursor-pointer"
          >
            <Calendar className="w-4 h-4 text-[#00f0ff]" />
            YouTube & Calendar
          </button>
        </div>

        {/* Live Meeting Transcript Drawer */}
        {isMeetingActive && (
          <div className="mt-4 w-full rounded-2xl border border-[#ff3046]/50 bg-[#0a0507] p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-mono text-[#ff3046] flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#ff3046] animate-ping" />
                LIVE MEETING TRANSCRIPT
              </span>
              <span className="text-[11px] text-slate-400">
                Keep speaker on · Tap Stop when done
              </span>
            </div>
            <div className="max-h-36 overflow-y-auto text-xs text-slate-200 whitespace-pre-wrap font-mono leading-relaxed">
              {meetingTranscript || "Listening to the meeting..."}
            </div>
          </div>
        )}
      </section>

      {/* Chat History Below */}
      <section className="flex-1 flex flex-col rounded-2xl border border-white/10 bg-white/[0.02] backdrop-blur-md overflow-hidden min-h-[260px]">
        <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
          <span className="text-[11px] font-mono tracking-[0.2em] text-slate-400">
            COMMS LOG
          </span>
          <span className="text-[11px] font-mono text-slate-500">
            English + Hinglish
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-[38vh]">
          {messages.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <p className="text-sm text-slate-300">
                &ldquo;At your service, Boss. Tap the mic or say{" "}
                <span className="text-[#00f0ff] font-mono">Hey Ultron</span>.&rdquo;
              </p>
              <p className="text-xs text-slate-500">
                Try: &quot;Kal 4 baje design review meeting set karo&quot; or
                tap Morning Brief.
              </p>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${
                  m.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-[#00f0ff]/15 border border-[#00f0ff]/35 text-slate-100"
                      : "bg-[#ff3046]/12 border border-[#ff3046]/35 text-slate-100"
                  }`}
                >
                  {m.text}
                </div>

                {m.calendarAction && (
                  <div className="mt-1.5 max-w-[85%] rounded-xl border border-white/15 bg-black/70 px-3 py-2 text-xs">
                    <div className="flex items-center gap-2 text-[#00f0ff] font-mono">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {m.calendarAction.created
                          ? `Event Created: ${m.calendarAction.title}`
                          : `Draft Event: ${m.calendarAction.title}`}
                      </span>
                    </div>
                    <p className="text-slate-400 mt-0.5 font-mono">
                      {new Date(m.calendarAction.startIso).toLocaleString()}
                    </p>
                    {m.calendarAction.htmlLink && (
                      <a
                        href={m.calendarAction.htmlLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-[#00f0ff] hover:underline"
                      >
                        View in Google Calendar{" "}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {m.calendarAction.needsWriteScope && (
                      <a
                        href="/api/auth/google?mode=write"
                        className="mt-1.5 inline-block rounded-lg border border-[#ff3046]/50 bg-[#ff3046]/20 px-2.5 py-1 text-[11px] text-[#ff8a96] hover:bg-[#ff3046]/30"
                      >
                        Enable Calendar Write & Connect
                      </a>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Text Input Fallback */}
        <form
          onSubmit={handleTextSubmit}
          className="border-t border-white/10 p-3 flex items-center gap-2 bg-black/40"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Message Ultron in English or Hinglish..."
            className="flex-1 rounded-xl border border-white/10 bg-black/70 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#ff3046]/70 focus:outline-none"
          />
          <button
            type="submit"
            disabled={isThinking || !input.trim()}
            className="rounded-xl bg-[#ff3046] p-2.5 text-white hover:bg-[#e02438] disabled:opacity-40 cursor-pointer"
            aria-label="Send message"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </section>

      <MorningBriefModal
        open={briefOpen}
        onClose={() => setBriefOpen(false)}
        brief={briefData}
        loading={briefLoading}
        watchlist={watchlist}
        onUpdateWatchlist={handleUpdateWatchlist}
        onRegenerate={handleMorningBrief}
        onSpeak={speak}
      />

      <GoogleWorkspaceModal
        open={googleOpen}
        onClose={() => setGoogleOpen(false)}
        authStatus={authStatus}
        onRefreshAuth={refreshAuth}
      />
    </div>
  );
}
