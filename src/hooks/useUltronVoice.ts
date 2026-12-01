"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

interface UseUltronVoiceOptions {
  onFinalCommand: (transcript: string) => void;
}

export function useUltronVoice({ onFinalCommand }: UseUltronVoiceOptions) {
  const [speechSupported, setSpeechSupported] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isMeetingActive, setIsMeetingActive] = useState(false);
  const [wakeWordEnabled, setWakeWordEnabled] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [meetingTranscript, setMeetingTranscript] = useState("");
  const [audioLevel, setAudioLevel] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const wakeRecRef = useRef<SpeechRecognitionLike | null>(null);
  const meetingRecRef = useRef<SpeechRecognitionLike | null>(null);
  const meetingActiveRef = useRef(false);
  const wakeEnabledRef = useRef(false);
  const speakingRef = useRef(false);
  const onFinalCommandRef = useRef(onFinalCommand);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    onFinalCommandRef.current = onFinalCommand;
  }, [onFinalCommand]);

  useEffect(() => {
    setSpeechSupported(Boolean(getSpeechRecognitionCtor()));
  }, []);

  const stopAudio = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    speakingRef.current = false;
    setIsSpeaking(false);
    setAudioLevel(0);
  }, []);

  const speak = useCallback(
    async (text: string) => {
      if (!text.trim()) return;
      stopAudio();
      setVoiceError(null);

      try {
        speakingRef.current = true;
        setIsSpeaking(true);

        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          // Fallback to browser SpeechSynthesis if ElevenLabs returns 402/quota error
          if (typeof window !== "undefined" && "speechSynthesis" in window) {
            setVoiceError(
              errData.error ||
                "ElevenLabs unavailable; using browser voice fallback."
            );
            const utter = new SpeechSynthesisUtterance(text);
            utter.lang = "en-IN";
            utter.rate = 1.02;
            const tick = () => {
              if (!speakingRef.current) return;
              setAudioLevel(0.25 + Math.random() * 0.4);
              rafRef.current = requestAnimationFrame(tick);
            };
            rafRef.current = requestAnimationFrame(tick);
            utter.onend = () => stopAudio();
            utter.onerror = () => stopAudio();
            window.speechSynthesis.cancel();
            window.speechSynthesis.speak(utter);
            return;
          }
          throw new Error(errData.error || "ElevenLabs TTS failed");
        }

        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.crossOrigin = "anonymous";
        audioRef.current = audio;

        // Hook up Web Audio AnalyserNode so the red core reacts to Ultron's voice
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext })
              .webkitAudioContext;
          if (!audioCtxRef.current) {
            audioCtxRef.current = new AudioCtx();
          }
          if (audioCtxRef.current.state === "suspended") {
            await audioCtxRef.current.resume();
          }
          const source = audioCtxRef.current.createMediaElementSource(audio);
          const analyser = audioCtxRef.current.createAnalyser();
          analyser.fftSize = 128;
          source.connect(analyser);
          analyser.connect(audioCtxRef.current.destination);

          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            if (!speakingRef.current) return;
            analyser.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
            const avg = sum / dataArray.length / 255;
            setAudioLevel(Math.min(1, avg * 2.4));
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        } catch {
          // Fallback gentle simulated pulse if AudioContext is restricted
          const tick = () => {
            if (!speakingRef.current) return;
            setAudioLevel(0.25 + Math.random() * 0.45);
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        }

        audio.onended = () => {
          URL.revokeObjectURL(url);
          stopAudio();
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          stopAudio();
        };

        await audio.play();
      } catch (err) {
        stopAudio();
        setVoiceError(
          err instanceof Error ? err.message : "Could not play voice reply."
        );
      }
    },
    [stopAudio]
  );

  // Stop wake listener helper
  const stopWakeListener = useCallback(() => {
    if (wakeRecRef.current) {
      try {
        wakeRecRef.current.onend = null;
        wakeRecRef.current.abort();
      } catch {
        // ignore
      }
      wakeRecRef.current = null;
    }
  }, []);

  // Start wake word background listener ("Hey Ultron")
  const startWakeListener = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || !wakeEnabledRef.current || meetingActiveRef.current) return;
    stopWakeListener();

    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-IN";

    let awaitingCommandAfterWake = false;

    rec.onresult = (event) => {
      if (speakingRef.current) return;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0]?.transcript || "";
        const lower = transcript.toLowerCase();

        const wakeMatch = lower.match(/\bhey\s+ultron\b[,.!?]?\s*(.*)/i);
        if (wakeMatch) {
          const remainder = (wakeMatch[1] || "").trim();
          if (res.isFinal) {
            if (remainder.length > 1) {
              setInterimText("");
              onFinalCommandRef.current(remainder);
            } else {
              awaitingCommandAfterWake = true;
              setInterimText("Listening for your command, Boss...");
            }
          } else {
            setInterimText(remainder || "Hey Ultron...");
          }
        } else if (awaitingCommandAfterWake && res.isFinal && transcript.trim()) {
          awaitingCommandAfterWake = false;
          setInterimText("");
          onFinalCommandRef.current(transcript.trim());
        }
      }
    };

    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        wakeEnabledRef.current = false;
        setWakeWordEnabled(false);
        setVoiceError("Microphone permission denied.");
      }
    };

    rec.onend = () => {
      if (wakeEnabledRef.current && !meetingActiveRef.current) {
        setTimeout(() => startWakeListener(), 350);
      }
    };

    wakeRecRef.current = rec;
    try {
      rec.start();
    } catch {
      // ignore start race
    }
  }, [stopWakeListener]);

  const toggleWakeWord = useCallback(() => {
    const next = !wakeEnabledRef.current;
    wakeEnabledRef.current = next;
    setWakeWordEnabled(next);
    if (next) {
      startWakeListener();
    } else {
      stopWakeListener();
      setInterimText("");
    }
  }, [startWakeListener, stopWakeListener]);

  // Push-to-talk single command listener
  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceError(
        "Web Speech API not supported in this browser. Use Chrome/Edge or type below."
      );
      return;
    }

    stopAudio();
    stopWakeListener();
    setVoiceError(null);

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
    }

    const rec = new Ctor();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = "en-IN"; // Supports English + Hinglish naturally

    let finalStr = "";

    rec.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const t = event.results[i][0]?.transcript || "";
        if (event.results[i].isFinal) {
          finalStr += t + " ";
        } else {
          interim += t;
        }
      }
      setInterimText((finalStr + interim).trim());
    };

    rec.onerror = (e) => {
      setIsListening(false);
      if (e.error !== "aborted" && e.error !== "no-speech") {
        setVoiceError(`Mic error: ${e.error}`);
      }
    };

    rec.onend = () => {
      setIsListening(false);
      setInterimText("");
      const cleaned = finalStr.trim();
      if (cleaned) {
        onFinalCommandRef.current(cleaned);
      }
      if (wakeEnabledRef.current && !meetingActiveRef.current) {
        setTimeout(() => startWakeListener(), 400);
      }
    };

    recognitionRef.current = rec;
    setIsListening(true);
    try {
      rec.start();
    } catch {
      setIsListening(false);
    }
  }, [startWakeListener, stopAudio, stopWakeListener]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
  }, []);

  // Meeting Mode continuous transcription
  const startMeetingMode = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceError("Web Speech API not supported in this browser.");
      return;
    }

    stopAudio();
    stopWakeListener();
    setVoiceError(null);
    setMeetingTranscript("");
    meetingActiveRef.current = true;
    setIsMeetingActive(true);

    const launch = () => {
      if (!meetingActiveRef.current) return;
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-IN";

      rec.onresult = (event) => {
        let interim = "";
        let finalized = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const t = event.results[i][0]?.transcript || "";
          if (event.results[i].isFinal) {
            finalized += t + " ";
          } else {
            interim += t;
          }
        }
        if (finalized.trim()) {
          setMeetingTranscript((prev) =>
            prev ? `${prev}\n${finalized.trim()}` : finalized.trim()
          );
        }
        setInterimText(interim.trim());
      };

      rec.onerror = (e) => {
        if (e.error === "not-allowed") {
          meetingActiveRef.current = false;
          setIsMeetingActive(false);
          setVoiceError("Microphone permission denied for Meeting Mode.");
        }
      };

      rec.onend = () => {
        if (meetingActiveRef.current) {
          setTimeout(launch, 250);
        }
      };

      meetingRecRef.current = rec;
      try {
        rec.start();
      } catch {
        // ignore
      }
    };

    launch();
  }, [stopAudio, stopWakeListener]);

  const stopMeetingMode = useCallback(() => {
    meetingActiveRef.current = false;
    setIsMeetingActive(false);
    setInterimText("");
    if (meetingRecRef.current) {
      try {
        meetingRecRef.current.onend = null;
        meetingRecRef.current.stop();
      } catch {
        // ignore
      }
      meetingRecRef.current = null;
    }
    if (wakeEnabledRef.current) {
      setTimeout(() => startWakeListener(), 400);
    }
  }, [startWakeListener]);

  useEffect(() => {
    return () => {
      stopAudio();
      stopWakeListener();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      if (meetingRecRef.current) {
        try {
          meetingRecRef.current.abort();
        } catch {
          // ignore
        }
      }
    };
  }, [stopAudio, stopWakeListener]);

  return {
    speechSupported,
    isListening,
    isSpeaking,
    isMeetingActive,
    wakeWordEnabled,
    interimText,
    meetingTranscript,
    setMeetingTranscript,
    audioLevel,
    voiceError,
    startListening,
    stopListening,
    toggleWakeWord,
    startMeetingMode,
    stopMeetingMode,
    speak,
    stopAudio,
  };
}
