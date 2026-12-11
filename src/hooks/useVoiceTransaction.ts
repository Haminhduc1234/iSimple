"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ParsedVoiceTransaction,
  parseVietnameseTransactionText,
} from "@/lib/voiceParser";
import { TransactionType } from "@/types";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onspeechend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export type VoiceStatus = "idle" | "listening" | "processing";
export type VoiceMode = "speech" | "unsupported";

interface UseVoiceTransactionOptions {
  todayISO: string;
  transactionType?: TransactionType;
  onResult: (parsed: ParsedVoiceTransaction) => void;
}

export function useVoiceTransaction({
  todayISO,
  transactionType,
  onResult,
}: UseVoiceTransactionOptions) {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [liveTranscript, setLiveTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<VoiceMode>("unsupported");

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const persistentRecognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = useRef("");
  const cancelledRef = useRef(false);
  const hadErrorRef = useRef(false);
  const processedSessionRef = useRef(false);
  const statusRef = useRef<VoiceStatus>("idle");
  const silenceTimerRef = useRef<number | null>(null);
  const stopFallbackTimerRef = useRef<number | null>(null);
  const finishSessionRef = useRef<(() => void) | null>(null);
  const onResultRef = useRef(onResult);
  const todayISORef = useRef(todayISO);
  const transactionTypeRef = useRef<TransactionType | undefined>(transactionType);

  onResultRef.current = onResult;
  todayISORef.current = todayISO;
  transactionTypeRef.current = transactionType;

  const updateStatus = useCallback((next: VoiceStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setMode(getSpeechRecognitionCtor() ? "speech" : "unsupported");
  }, []);

  const clearTimers = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (stopFallbackTimerRef.current !== null) {
      window.clearTimeout(stopFallbackTimerRef.current);
      stopFallbackTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      clearTimers();
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [clearTimers]);

  const startListening = useCallback(() => {
    if (statusRef.current !== "idle") return;
    setError(null);
    setLiveTranscript("");
    transcriptRef.current = "";
    cancelledRef.current = false;
    hadErrorRef.current = false;
    processedSessionRef.current = false;

    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      setError("Trình duyệt này chưa hỗ trợ nhận diện giọng nói.");
      return;
    }

    try {
      let recognition = persistentRecognitionRef.current;
      if (!recognition) {
        recognition = new SpeechCtor();
        persistentRecognitionRef.current = recognition;
      }
      recognition.lang = "vi-VN";
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      const finishRecognitionSession = (shouldAbort = false) => {
        if (processedSessionRef.current || cancelledRef.current) return;
        processedSessionRef.current = true;
        clearTimers();
        const prev = recognitionRef.current;
        recognitionRef.current = null;
        finishSessionRef.current = null;
        if (shouldAbort && prev) {
          try {
            prev.abort();
          } catch {
            // Ignore
          }
        }
        const finalText = transcriptRef.current.trim();
        if (finalText) {
          const parsed = parseVietnameseTransactionText(
            finalText,
            todayISORef.current,
            transactionTypeRef.current
          );
          onResultRef.current(parsed);
        } else if (!hadErrorRef.current) {
          setError("Chưa nghe rõ nội dung. Vui lòng thử lại.");
        }
        updateStatus("idle");
      };

      finishSessionRef.current = () => finishRecognitionSession(true);

      const safeStopRecognition = () => {
        try {
          recognition.stop();
        } catch {
          finishRecognitionSession(true);
          return;
        }
        if (stopFallbackTimerRef.current !== null) {
          window.clearTimeout(stopFallbackTimerRef.current);
        }
        stopFallbackTimerRef.current = window.setTimeout(() => {
          finishRecognitionSession(true);
        }, 900);
      };

      recognition.onresult = (event) => {
        const segments: string[] = [];
        let hasFinal = false;
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const part = res[0]?.transcript?.trim();
          if (part) segments.push(part);
          if (res.isFinal) hasFinal = true;
        }
        transcriptRef.current = segments.join(" ").replace(/\s+/g, " ").trim();
        setLiveTranscript(transcriptRef.current);

        if (silenceTimerRef.current !== null) {
          window.clearTimeout(silenceTimerRef.current);
        }

        if (transcriptRef.current) {
          const delay = hasFinal ? 450 : 1600;
          silenceTimerRef.current = window.setTimeout(() => {
            safeStopRecognition();
          }, delay);
        }
      };

      recognition.onspeechend = () => {
        if (transcriptRef.current) {
          if (silenceTimerRef.current !== null) {
            window.clearTimeout(silenceTimerRef.current);
          }
          silenceTimerRef.current = window.setTimeout(() => {
            safeStopRecognition();
          }, 600);
        }
      };

      recognition.onerror = (event) => {
        clearTimers();
        if (cancelledRef.current) return;
        hadErrorRef.current = true;
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setError("Vui lòng cấp quyền Micro cho trình duyệt.");
        } else if (event.error === "no-speech") {
          setError("Không nghe thấy giọng nói. Hãy thử lại.");
        } else if (event.error !== "aborted") {
          setError("Không thể nhận diện giọng nói trên trình duyệt.");
        }
        recognitionRef.current = null;
        updateStatus("idle");
      };

      recognition.onend = () => {
        finishRecognitionSession(false);
      };

      recognitionRef.current = recognition;
      updateStatus("listening");
      try {
        recognition.start();
      } catch {
        try {
          recognition.abort();
        } catch {
          // Ignore
        }
        const fresh = new SpeechCtor();
        fresh.lang = recognition.lang;
        fresh.interimResults = recognition.interimResults;
        fresh.continuous = recognition.continuous;
        fresh.maxAlternatives = recognition.maxAlternatives;
        fresh.onresult = recognition.onresult;
        fresh.onspeechend = recognition.onspeechend;
        fresh.onerror = recognition.onerror;
        fresh.onend = recognition.onend;
        persistentRecognitionRef.current = fresh;
        recognitionRef.current = fresh;
        fresh.start();
      }
    } catch {
      recognitionRef.current = null;
      setError("Không khởi động được Micro.");
      updateStatus("idle");
    }
  }, [clearTimers, updateStatus]);

  const stopListening = useCallback(() => {
    if (statusRef.current !== "listening") return;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        finishSessionRef.current?.();
        return;
      }
      if (stopFallbackTimerRef.current !== null) {
        window.clearTimeout(stopFallbackTimerRef.current);
      }
      stopFallbackTimerRef.current = window.setTimeout(() => {
        finishSessionRef.current?.();
      }, 900);
    }
  }, []);

  const cancelListening = useCallback(() => {
    cancelledRef.current = true;
    setLiveTranscript("");
    setError(null);
    clearTimers();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    updateStatus("idle");
  }, [clearTimers, updateStatus]);

  const clearError = useCallback(() => setError(null), []);

  return {
    status,
    mode,
    liveTranscript,
    error,
    startListening,
    stopListening,
    cancelListening,
    clearError,
  };
}
