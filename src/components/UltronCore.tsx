"use client";

import React from "react";

export type CoreState =
  | "idle"
  | "listening"
  | "thinking"
  | "speaking"
  | "meeting";

interface UltronCoreProps {
  state: CoreState;
  audioLevel: number; // 0 to 1
  onClick?: () => void;
}

export function UltronCore({ state, audioLevel, onClick }: UltronCoreProps) {
  const isListening = state === "listening" || state === "meeting";
  const isSpeaking = state === "speaking";
  const isThinking = state === "thinking";

  // Dynamic scale driven by live speech amplitude when speaking, or gentle breath
  const dynamicScale = isSpeaking
    ? 1 + audioLevel * 0.28
    : isListening
    ? 1.07
    : isThinking
    ? 1.03
    : 1;

  const glowIntensity = isSpeaking
    ? 0.65 + audioLevel * 0.35
    : isListening
    ? 0.8
    : isThinking
    ? 0.55
    : 0.35;

  const statusLabel =
    state === "listening"
      ? "LISTENING..."
      : state === "meeting"
      ? "MEETING CAPTURE ACTIVE"
      : state === "thinking"
      ? "PROCESSING..."
      : state === "speaking"
      ? "ULTRON SPEAKING"
      : "STANDBY · SAY \"HEY ULTRON\"";

  return (
    <div className="flex flex-col items-center justify-center select-none">
      <button
        type="button"
        onClick={onClick}
        aria-label="Toggle Ultron Microphone"
        className="relative flex items-center justify-center w-52 h-52 sm:w-60 sm:h-60 rounded-full focus:outline-none group cursor-pointer"
      >
        {/* Ambient outer aura */}
        <div
          className="absolute inset-0 rounded-full transition-all duration-150 pointer-events-none"
          style={{
            background: `radial-gradient(circle, rgba(255,48,70,${
              glowIntensity * 0.45
            }) 0%, rgba(0,240,255,${
              isThinking || isListening ? 0.14 : 0.06
            }) 52%, transparent 72%)`,
            transform: `scale(${dynamicScale * 1.12})`,
          }}
        />

        {/* Outer cyan telemetry ring */}
        <div
          className={`absolute inset-2 rounded-full border border-[#00f0ff]/35 border-dashed animate-spin-slow ${
            isListening || isSpeaking ? "border-[#00f0ff]/70" : ""
          }`}
        />

        {/* Middle counter-rotating red HUD ring */}
        <div
          className={`absolute inset-6 rounded-full border-2 border-[#ff3046]/50 border-t-transparent border-b-transparent animate-spin-reverse ${
            isThinking ? "border-[#00f0ff] border-t-transparent" : ""
          }`}
        />

        {/* Inner pulse ring */}
        <div
          className={`absolute inset-10 rounded-full border border-[#ff3046]/70 ${
            isListening ? "animate-pulse-ring" : ""
          }`}
          style={{
            boxShadow: `0 0 ${18 + audioLevel * 30}px rgba(255,48,70,${
              glowIntensity * 0.85
            })`,
          }}
        />

        {/* Glowing Red Core Sphere */}
        <div
          className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full transition-transform duration-75 flex items-center justify-center"
          style={{
            transform: `scale(${dynamicScale})`,
            background:
              "radial-gradient(circle at 38% 35%, #ff8a96 0%, #ff3046 42%, #7a0818 82%, #190005 100%)",
            boxShadow: `0 0 ${28 + audioLevel * 45}px rgba(255,48,70,${
              0.7 + audioLevel * 0.3
            }), 0 0 60px rgba(0,240,255,${isThinking ? 0.45 : 0.15})`,
          }}
        >
          {/* Inner core eye slit / reactor */}
          <div className="w-10 h-10 rounded-full border border-white/40 bg-black/30 backdrop-blur-xs flex items-center justify-center">
            <div
              className={`w-3.5 h-3.5 rounded-full transition-all duration-150 ${
                isListening
                  ? "bg-[#00f0ff] shadow-[0_0_14px_#00f0ff]"
                  : "bg-white shadow-[0_0_12px_#ff3046]"
              }`}
            />
          </div>
        </div>
      </button>

      {/* Telemetry Status Pill */}
      <div className="mt-3 flex items-center gap-2 px-3.5 py-1 rounded-full border border-white/10 bg-white/[0.03] backdrop-blur-md">
        <span
          className={`w-2 h-2 rounded-full ${
            state === "listening" || state === "meeting"
              ? "bg-[#00f0ff] animate-ping"
              : state === "speaking"
              ? "bg-[#ff3046] animate-pulse"
              : state === "thinking"
              ? "bg-amber-400 animate-pulse"
              : "bg-[#ff3046]/70"
          }`}
        />
        <span className="text-[11px] font-mono tracking-[0.2em] text-slate-300">
          {statusLabel}
        </span>
      </div>
    </div>
  );
}
