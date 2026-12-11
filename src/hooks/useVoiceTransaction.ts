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

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Không đọc được dữ liệu âm thanh."));
    reader.readAsDataURL(blob);
  });
}

export type VoiceStatus = "idle" | "listening" | "processing";
export type VoiceMode = "speech" | "audio" | "unsupported";

interface UseVoiceTransactionOptions {
  todayISO: string;
  transactionType?: TransactionType;
  onResult: (parsed: ParsedVoiceTransaction, source: "gemini" | "fallback") => void;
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
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const transcriptRef = useRef("");
  const cancelledRef = useRef(false);
  const hadErrorRef = useRef(false);
  const processedSessionRef = useRef(false);
  const statusRef = useRef<VoiceStatus>("idle");
  const silenceTimerRef = useRef<number | null>(null);
  const stopFallbackTimerRef = useRef<number | null>(null);
  const maxDurationTimerRef = useRef<number | null>(null);
  const vadFrameRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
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
    if (
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== "undefined"
    ) {
      setMode("audio");
    } else if (getSpeechRecognitionCtor()) {
      setMode("speech");
    } else {
      setMode("unsupported");
    }
  }, []);

  const clearTimersAndVad = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (stopFallbackTimerRef.current !== null) {
      window.clearTimeout(stopFallbackTimerRef.current);
      stopFallbackTimerRef.current = null;
    }
    if (maxDurationTimerRef.current !== null) {
      window.clearTimeout(maxDurationTimerRef.current);
      maxDurationTimerRef.current = null;
    }
    if (vadFrameRef.current !== null) {
      window.cancelAnimationFrame(vadFrameRef.current);
      vadFrameRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
  }, []);

  const stopMediaStream = useCallback(() => {
    clearTimersAndVad();
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, [clearTimersAndVad]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // Ignore cleanup errors
      }
      stopMediaStream();
    };
  }, [stopMediaStream]);

  const parseTranscriptWithServer = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) {
      updateStatus("idle");
      setError("Chưa nghe rõ nội dung. Vui lòng thử lại.");
      return;
    }
    updateStatus("processing");
    try {
      const res = await fetch("/api/transactions/parse-voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: trimmed,
          todayISO: todayISORef.current,
          fixedType: transactionTypeRef.current,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        source?: "gemini" | "fallback";
        data?: ParsedVoiceTransaction;
        error?: string;
      };
      if (res.ok && json.ok && json.data) {
        onResultRef.current(json.data, json.source || "fallback");
      } else {
        const fallback = parseVietnameseTransactionText(
          trimmed,
          todayISORef.current,
          transactionTypeRef.current
        );
        onResultRef.current(fallback, "fallback");
      }
    } catch {
      const fallback = parseVietnameseTransactionText(
        trimmed,
        todayISORef.current,
        transactionTypeRef.current
      );
      onResultRef.current(fallback, "fallback");
    } finally {
      updateStatus("idle");
    }
  }, [updateStatus]);

  const parseAudioWithServer = useCallback(async (blob: Blob, mimeType: string) => {
    updateStatus("processing");
    try {
      const audioBase64 = await blobToBase64(blob);
      const res = await fetch("/api/transactions/parse-voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64,
          mimeType,
          todayISO: todayISORef.current,
          fixedType: transactionTypeRef.current,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        source?: "gemini" | "fallback";
        data?: ParsedVoiceTransaction;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.data) {
        setError(json.error || "Không thể nhận diện đoạn ghi âm.");
        return;
      }
      if (json.data.transcript) {
        setLiveTranscript(json.data.transcript);
      }
      onResultRef.current(json.data, json.source || "gemini");
    } catch {
      setError("Lỗi kết nối khi phân tích giọng nói.");
    } finally {
      updateStatus("idle");
    }
  }, [updateStatus]);

  const startListening = useCallback(async () => {
    if (statusRef.current !== "idle") return;
    setError(null);
    setLiveTranscript("");
    transcriptRef.current = "";
    cancelledRef.current = false;
    hadErrorRef.current = false;
    processedSessionRef.current = false;

    // Ưu tiên MediaRecorder + Gemini Audio (ổn định trên iOS PWA, Safari, Android, Desktop)
    if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined") {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        audioChunksRef.current = [];

        const preferredMime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : MediaRecorder.isTypeSupported("audio/webm")
            ? "audio/webm"
            : MediaRecorder.isTypeSupported("audio/mp4")
              ? "audio/mp4"
              : "";

        const recorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime })
          : new MediaRecorder(stream);

        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            audioChunksRef.current.push(e.data);
          }
        };

        recorder.onstop = () => {
          const mimeType = recorder.mimeType || preferredMime || "audio/webm";
          const blob = new Blob(audioChunksRef.current, { type: mimeType });
          audioChunksRef.current = [];
          mediaRecorderRef.current = null;
          stopMediaStream();

          if (cancelledRef.current) {
            updateStatus("idle");
            return;
          }
          if (blob.size < 256) {
            setError("Đoạn ghi âm quá ngắn. Vui lòng thử lại.");
            updateStatus("idle");
            return;
          }
          void parseAudioWithServer(blob, mimeType);
        };

        mediaRecorderRef.current = recorder;
        updateStatus("listening");
        recorder.start();

        // Tự động dừng khi im lặng ~1.6s sau khi đã nói (hoặc tối đa 15s)
        maxDurationTimerRef.current = window.setTimeout(() => {
          if (recorder.state !== "inactive") {
            recorder.stop();
          }
        }, 15000);

        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext })
              .webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            if (ctx.state === "suspended") {
              await ctx.resume();
            }
            audioContextRef.current = ctx;
            const source = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 512;
            source.connect(analyser);
            const data = new Uint8Array(analyser.frequencyBinCount);

            let hasSpoken = false;
            let lastSoundAt = performance.now();

            const checkSilence = () => {
              if (recorder.state === "inactive" || cancelledRef.current) return;
              analyser.getByteTimeDomainData(data);
              let sumSquares = 0;
              for (let i = 0; i < data.length; i++) {
                const v = (data[i] - 128) / 128;
                sumSquares += v * v;
              }
              const rms = Math.sqrt(sumSquares / data.length);
              const now = performance.now();

              if (rms > 0.025) {
                hasSpoken = true;
                lastSoundAt = now;
              } else if (hasSpoken && now - lastSoundAt > 1600) {
                recorder.stop();
                return;
              }

              vadFrameRef.current = window.requestAnimationFrame(checkSilence);
            };

            vadFrameRef.current = window.requestAnimationFrame(checkSilence);
          }
        } catch {
          // Ignore AudioContext errors; user can still stop manually or hit 15s cap
        }
      } catch {
        stopMediaStream();
        setError("Vui lòng cấp quyền Micro để ghi âm.");
        updateStatus("idle");
      }
      return;
    }

    // Fallback Web Speech API nếu trình duyệt không hỗ trợ MediaRecorder
    const SpeechCtor = getSpeechRecognitionCtor();
    if (SpeechCtor) {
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
          clearTimersAndVad();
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
            void parseTranscriptWithServer(finalText);
          } else {
            if (!hadErrorRef.current) {
              setError("Chưa nghe rõ nội dung. Vui lòng thử lại.");
            }
            updateStatus("idle");
          }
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
            const delay = hasFinal ? 500 : 1800;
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
          clearTimersAndVad();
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
        return;
      } catch {
        recognitionRef.current = null;
        setError("Không khởi động được Micro.");
        updateStatus("idle");
        return;
      }
    }

    setError("Trình duyệt này chưa hỗ trợ nhập bằng giọng nói.");
  }, [clearTimersAndVad, parseAudioWithServer, parseTranscriptWithServer, stopMediaStream, updateStatus]);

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
    } else if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const cancelListening = useCallback(() => {
    cancelledRef.current = true;
    setLiveTranscript("");
    setError(null);
    clearTimersAndVad();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    stopMediaStream();
    updateStatus("idle");
  }, [clearTimersAndVad, stopMediaStream, updateStatus]);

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
