import { useCallback, useEffect, useRef, useState } from 'react';
import { requestTtsAudio, sendChat } from '../lib/api';
import {
  LANGUAGE_OPTIONS,
  SILENCE_TIMEOUT_MS,
  resolveSpeechVoice,
  stripForSpeech,
} from '../lib/constants';
import { buildCallRecord } from '../lib/callSummary';

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function makeMessage(role, content, extra = {}) {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    role,
    content,
    timestamp: new Date().toISOString(),
    latency_ms: extra.latency_ms ?? null,
    tools_used: extra.tools_used || [],
    systemNote: Boolean(extra.systemNote),
  };
}

const FILLER_NOISE_SET = new Set([
  'uh', 'um', 'umm', 'hmm', 'hm', 'ah', 'ahh', 'eh', 'oh', 'mm', 'mhm', 'shh', 'tsk',
]);

const INTERRUPT_KEYWORDS = new Set([
  'stop', 'wait', 'hold', 'pause', 'no', 'yes', 'hey', 'hello', 'excuse',
  'cancel', 'ruko', 'suno', 'nahi', 'haan', 'han', 'please',
]);

function isLikelyNoise(candidate, confidence) {
  const clean = candidate.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').trim();
  if (!clean || clean.length < 2) return true;

  // Reject low-confidence final results (Chrome often emits confidence=0 for interim)
  if (typeof confidence === 'number' && confidence > 0 && confidence < 0.15) {
    return true;
  }

  const words = clean.split(/\s+/);
  if (words.length === 1 && FILLER_NOISE_SET.has(words[0])) {
    return true;
  }
  return false;
}

function shouldTriggerBargeIn(candidate, confidence, spokenText) {
  if (isLikelyNoise(candidate, confidence)) return false;

  const cleanCand = candidate.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').trim();
  const cleanSpoken = String(spokenText || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').trim();
  if (!cleanCand) return false;

  const candWords = cleanCand.split(/\s+/);
  const hasInterruptWord = candWords.some((w) => INTERRUPT_KEYWORDS.has(w));
  if (!hasInterruptWord && cleanCand.length < 4) return false;

  if (cleanSpoken && cleanSpoken.includes(cleanCand)) return false;
  if (cleanSpoken && candWords.length >= 2) {
    const spokenSet = new Set(cleanSpoken.split(/\s+/));
    const overlap = candWords.filter((w) => spokenSet.has(w)).length;
    if (overlap / candWords.length >= 0.7) return false;
  }

  return true;
}

// Late recognition of Aria's own voice, heard by the mic just after she stops
function isEcho(heard, spoken) {
  const words = (t) => t.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, '').split(/\s+/).filter(Boolean);
  const h = words(heard);
  if (h.length < 3) return false;
  const said = new Set(words(spoken));
  return h.filter((w) => said.has(w)).length / h.length >= 0.7;
}

export function useVoiceAgent({ settings, onCallComplete, nextCallNumber, onOrdersMaybeChanged }) {
  const [status, setStatus] = useState('Idle'); // Idle | Listening | Thinking | Speaking
  const [inCall, setInCall] = useState(false);
  const [messages, setMessages] = useState([]);
  const [handoff, setHandoff] = useState(null);
  const [interimText, setInterimText] = useState('');
  const [callSeconds, setCallSeconds] = useState(0);
  const [errorBanner, setErrorBanner] = useState(null); // { type: 'mic' | 'api' | 'stt', message }
  const [lastCallRecord, setLastCallRecord] = useState(null);
  const [ttsMode, setTtsMode] = useState('browser'); // 'backend' | 'browser'
  const [availableVoices, setAvailableVoices] = useState([]);
  const [sttSupported] = useState(() => Boolean(getSpeechRecognitionCtor()));

  // Refs prevent stale closures inside Web Speech callbacks and timers
  const settingsRef = useRef(settings);
  const statusRef = useRef('Idle');
  const inCallRef = useRef(false);
  const messagesRef = useRef([]);
  const handoffRef = useRef(null);
  const callStartedAtRef = useRef(null);
  const nextCallNumberRef = useRef(nextCallNumber);
  const conversationIdRef = useRef('');

  const recognitionRef = useRef(null);
  const startRecognitionRef = useRef(null);
  const micStreamRef = useRef(null);
  const activeAudioRef = useRef(null);
  const activeAudioRevokeRef = useRef(null);
  const activeSpeechTextRef = useRef('');
  const speechCharIndexRef = useRef(0);
  const speechSessionIdRef = useRef(0);
  const speechResolveRef = useRef(null);
  const speechWatchdogRef = useRef(null);
  const lastSpokenRef = useRef({ text: '', at: 0 });
  const isResumingSpeedRef = useRef(false);

  const silenceTimerRef = useRef(null);
  const silenceWarnedRef = useRef(false);
  const finalBufferRef = useRef('');
  const finalDebounceRef = useRef(null);
  const restartTimerRef = useRef(null);
  const durationIntervalRef = useRef(null);
  const abortControllerRef = useRef(null);
  const endCallRef = useRef(null);

  useEffect(() => {
    nextCallNumberRef.current = nextCallNumber;
  }, [nextCallNumber]);

  const setStatusSynced = useCallback((nextStatus) => {
    statusRef.current = nextStatus;
    setStatus(nextStatus);
  }, []);

  const setMessagesSynced = useCallback((updater) => {
    setMessages((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      messagesRef.current = next;
      return next;
    });
  }, []);

  // Load browser speechSynthesis voices
  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return undefined;
    const loadVoices = () => {
      const voices = window.speechSynthesis.getVoices() || [];
      setAvailableVoices(voices);
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  // Clear timers helper
  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const clearDebounceTimer = useCallback(() => {
    if (finalDebounceRef.current) {
      clearTimeout(finalDebounceRef.current);
      finalDebounceRef.current = null;
    }
  }, []);

  // Stop any playing audio / speechSynthesis
  const stopSpeaking = useCallback(() => {
    speechSessionIdRef.current += 1;
    activeSpeechTextRef.current = '';
    speechCharIndexRef.current = 0;
    isResumingSpeedRef.current = false;

    if (speechWatchdogRef.current) {
      clearTimeout(speechWatchdogRef.current);
      speechWatchdogRef.current = null;
    }

    if (speechResolveRef.current) {
      const done = speechResolveRef.current;
      speechResolveRef.current = null;
      done();
    }

    if (activeAudioRef.current) {
      try {
        activeAudioRef.current.pause();
        activeAudioRef.current.src = '';
      } catch {
        // ignore cleanup error
      }
      activeAudioRef.current = null;
    }
    if (activeAudioRevokeRef.current) {
      activeAudioRevokeRef.current();
      activeAudioRevokeRef.current = null;
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }, []);

  const stopRecognition = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  }, []);

  // Browser speechSynthesis runner with live speed re-sync support
  const speakWithBrowser = useCallback(
    (fullText, startOffset = 0, sessionId, externalResolve = null) =>
      new Promise((resolve) => {
        const done = externalResolve || resolve;
        speechResolveRef.current = done;

        const finish = () => {
          if (speechWatchdogRef.current) {
            clearTimeout(speechWatchdogRef.current);
            speechWatchdogRef.current = null;
          }
          if (speechResolveRef.current === done) {
            speechResolveRef.current = null;
          }
          if (speechSessionIdRef.current === sessionId) {
            activeSpeechTextRef.current = '';
            speechCharIndexRef.current = 0;
          }
          done();
          if (externalResolve) resolve();
        };

        if (typeof window === 'undefined' || !window.speechSynthesis) {
          finish();
          return;
        }
        const cleaned = stripForSpeech(fullText);
        const slice = cleaned.slice(startOffset).trim();
        if (!slice) {
          finish();
          return;
        }

        activeSpeechTextRef.current = cleaned;
        speechCharIndexRef.current = startOffset;

        const utterance = new SpeechSynthesisUtterance(slice);
        const voices = window.speechSynthesis.getVoices() || availableVoices;
        const resolved = resolveSpeechVoice(
          voices,
          settingsRef.current.voiceId,
          settingsRef.current.language
        );

        if (resolved.voice) utterance.voice = resolved.voice;
        utterance.lang = resolved.lang;
        utterance.pitch = resolved.pitch;
        const rate = Math.min(1.3, Math.max(0.7, Number(settingsRef.current.speed) || 1.0));
        utterance.rate = rate;

        // Safety watchdog: Chrome sometimes drops speechSynthesis.onend; never hang on Speaking.
        if (speechWatchdogRef.current) clearTimeout(speechWatchdogRef.current);
        const wordCount = slice.split(/\s+/).length;
        const estimatedMs = Math.max(4500, Math.min(35000, Math.round((wordCount / (2.2 * rate)) * 1000) + 4500));
        speechWatchdogRef.current = setTimeout(() => {
          if (speechSessionIdRef.current === sessionId && !isResumingSpeedRef.current) {
            try {
              window.speechSynthesis.cancel();
            } catch {
              // ignore
            }
            finish();
          }
        }, estimatedMs);

        utterance.onboundary = (event) => {
          if (typeof event.charIndex === 'number') {
            speechCharIndexRef.current = startOffset + event.charIndex;
          }
        };

        utterance.onend = () => {
          if (isResumingSpeedRef.current) {
            if (externalResolve) resolve();
            return;
          }
          finish();
        };

        utterance.onerror = () => {
          if (isResumingSpeedRef.current) {
            if (externalResolve) resolve();
            return;
          }
          finish();
        };

        try {
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(utterance);
        } catch {
          finish();
        }
      }),
    [availableVoices]
  );

  // Sync live speed updates mid-call
  useEffect(() => {
    const prevSpeed = settingsRef.current.speed;
    settingsRef.current = settings;

    const newSpeed = Math.min(1.3, Math.max(0.7, Number(settings.speed) || 1.0));
    if (prevSpeed === newSpeed) return;

    // 1. Live audio element playbackRate update (ElevenLabs / backend TTS)
    if (activeAudioRef.current) {
      activeAudioRef.current.playbackRate = newSpeed;
      return;
    }

    // 2. Live browser speechSynthesis speed change from current word position
    if (
      statusRef.current === 'Speaking' &&
      activeSpeechTextRef.current &&
      typeof window !== 'undefined' &&
      window.speechSynthesis?.speaking
    ) {
      const currentText = activeSpeechTextRef.current;
      const resumeIndex = Math.max(0, speechCharIndexRef.current);
      const sessionId = speechSessionIdRef.current;
      const pendingResolve = speechResolveRef.current;
      isResumingSpeedRef.current = true;
      window.speechSynthesis.cancel();
      setTimeout(() => {
        isResumingSpeedRef.current = false;
        if (speechSessionIdRef.current === sessionId && inCallRef.current) {
          speakWithBrowser(currentText, resumeIndex, sessionId, pendingResolve);
        } else if (pendingResolve && speechResolveRef.current === pendingResolve) {
          speechResolveRef.current = null;
          pendingResolve();
        }
      }, 40);
    }
  }, [settings, speakWithBrowser]);

  // Unified speak helper (optional backend ElevenLabs TTS -> automatic browser speechSynthesis fallback)
  const speakText = useCallback(
    async (text, { onAfterSpeak } = {}) => {
      const cleaned = stripForSpeech(text);
      if (!cleaned) {
        onAfterSpeak?.();
        return;
      }

      stopSpeaking();
      const sessionId = speechSessionIdRef.current;
      setStatusSynced('Speaking');
      clearSilenceTimer();

      let usedBackend = false;
      const ttsAudio = await requestTtsAudio({
        text: cleaned,
        voiceId: settingsRef.current.voiceId,
        speed: settingsRef.current.speed,
        language: settingsRef.current.language,
      });

      if (speechSessionIdRef.current !== sessionId) {
        ttsAudio?.revoke?.();
        return;
      }

      if (ttsAudio?.src) {
        usedBackend = true;
        setTtsMode('backend');
        activeSpeechTextRef.current = cleaned;
        activeAudioRevokeRef.current = ttsAudio.revoke;

        await new Promise((resolve) => {
          const audio = new Audio(ttsAudio.src);
          audio.playbackRate = Math.min(1.3, Math.max(0.7, Number(settingsRef.current.speed) || 1.0));
          activeAudioRef.current = audio;

          const finish = () => {
            if (activeAudioRef.current === audio) {
              activeAudioRef.current = null;
            }
            ttsAudio.revoke?.();
            activeAudioRevokeRef.current = null;
            if (speechSessionIdRef.current === sessionId) {
              activeSpeechTextRef.current = '';
            }
            resolve();
          };

          audio.onended = finish;
          audio.onerror = () => {
            usedBackend = false;
            finish();
          };
          audio.play().catch(() => {
            usedBackend = false;
            finish();
          });
        });
      }

      if (!usedBackend && speechSessionIdRef.current === sessionId) {
        setTtsMode('browser');
        await speakWithBrowser(cleaned, 0, sessionId);
      }

      if (speechSessionIdRef.current === sessionId) {
        lastSpokenRef.current = { text: cleaned, at: Date.now() };
        onAfterSpeak?.();
      }
    },
    [clearSilenceTimer, setStatusSynced, speakWithBrowser, stopSpeaking]
  );

  // Silence lines follow the selected language, or the caller's script on Auto
  const silenceLine = useCallback((en, hinglish, hindi) => {
    const said = messagesRef.current.filter((m) => m.role === 'user').at(-1)?.content || '';
    const lang = settingsRef.current.language;
    if (lang === 'Hindi' || (lang === 'Auto' && /[\u0900-\u097F]/.test(said))) return hindi;
    if (lang === 'Hinglish' || (lang === 'Auto' && /\b(hai|mera|kya|nahi|haan)\b/i.test(said))) return hinglish;
    return en;
  }, []);

  // Schedule 12s silence check-in / auto-end
  const armSilenceTimer = useCallback(() => {
    clearSilenceTimer();
    if (!inCallRef.current || statusRef.current !== 'Listening') return;

    silenceTimerRef.current = setTimeout(() => {
      if (!inCallRef.current || statusRef.current !== 'Listening') return;

      if (!silenceWarnedRef.current) {
        silenceWarnedRef.current = true;
        const checkIn = silenceLine(
          'Are you still there? Let me know if you need help with your order.',
          'Kya aap abhi line par hain? Order mein help chahiye toh bataiye.',
          'क्या आप अभी लाइन पर हैं? ऑर्डर में मदद चाहिए तो बताइए।');
        setMessagesSynced((prev) => [...prev, makeMessage('assistant', checkIn, { systemNote: true })]);
        speakText(checkIn, {
          onAfterSpeak: () => {
            if (inCallRef.current) {
              setStatusSynced('Listening');
              armSilenceTimer();
            }
          },
        });
      } else {
        const goodbye = silenceLine(
          "Since I didn't hear back, I'll end the call for now. Feel free to call again!",
          'Aapki awaaz nahi aa rahi, isliye main call end kar rahi hoon. Dobara call kar sakte hain.',
          'आपकी आवाज़ नहीं आ रही, इसलिए मैं कॉल समाप्त कर रही हूँ। आप दोबारा कॉल कर सकते हैं।');
        setMessagesSynced((prev) => [...prev, makeMessage('assistant', goodbye, { systemNote: true })]);
        speakText(goodbye, {
          onAfterSpeak: () => {
            endCallRef.current?.('silence_timeout');
          },
        });
      }
    }, SILENCE_TIMEOUT_MS);
  }, [clearSilenceTimer, setMessagesSynced, setStatusSynced, silenceLine, speakText]);

  // Send user utterance to backend /api/chat
  const processUserTurn = useCallback(
    async (rawText, { fromTextInput = false } = {}) => {
      const text = String(rawText || '').trim();
      if (!text) return;

      clearSilenceTimer();
      clearDebounceTimer();
      finalBufferRef.current = '';
      setInterimText('');
      silenceWarnedRef.current = false;

      if (statusRef.current === 'Speaking') {
        stopSpeaking();
      }

      // Auto-start call session seamlessly when user types from Idle
      if (!inCallRef.current) {
        conversationIdRef.current = globalThis.crypto?.randomUUID?.() || `aria-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        inCallRef.current = true;
        setInCall(true);
        messagesRef.current = [];
        setMessagesSynced([]);
        handoffRef.current = null;
        setHandoff(null);
        setLastCallRecord(null);
        startRecognitionRef.current?.();
        callStartedAtRef.current = new Date();
        setCallSeconds(0);
        if (durationIntervalRef.current) clearInterval(durationIntervalRef.current);
        durationIntervalRef.current = setInterval(() => {
          if (callStartedAtRef.current) {
            setCallSeconds(Math.floor((Date.now() - callStartedAtRef.current.getTime()) / 1000));
          }
        }, 1000);
      }

      setErrorBanner((prev) => (prev?.type === 'api' ? null : prev));

      const userMsg = makeMessage('user', text);
      const updatedHistory = [...messagesRef.current, userMsg];
      setMessagesSynced(updatedHistory);
      setStatusSynced('Thinking');

      // Send only real conversational turns starting from the first user message
      const firstUserIndex = updatedHistory.findIndex((m) => m.role === 'user');
      const apiMessages = updatedHistory
        .slice(firstUserIndex === -1 ? 0 : firstUserIndex)
        .filter((m) => !m.systemNote)
        .map((m) => ({ role: m.role, content: m.content }));

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const result = await sendChat({
          conversationId: conversationIdRef.current,
          messages: apiMessages,
          config: settingsRef.current,
          signal: controller.signal,
        });

        if (abortControllerRef.current !== controller) return;

        const replyText = result.reply || "I'm sorry, I didn't catch that. Could you repeat?";
        const assistantMsg = makeMessage('assistant', replyText, {
          latency_ms: result.latency_ms,
          tools_used: result.tools_used || [],
        });

        setMessagesSynced((prev) => [...prev, assistantMsg]);

        if (result.handoff) {
          handoffRef.current = result.handoff;
          setHandoff(result.handoff);
        }

        // Refresh sample orders table automatically if cancel_order ran
        if (
          Array.isArray(result.tools_used) &&
          result.tools_used.some((t) => t.name === 'cancel_order' && t.result?.ok)
        ) {
          onOrdersMaybeChanged?.();
        }

        await speakText(replyText, {
          onAfterSpeak: () => {
            if (inCallRef.current) {
              setStatusSynced('Listening');
              armSilenceTimer();
            } else {
              setStatusSynced('Idle');
            }
          },
        });
      } catch (err) {
        if (err?.name === 'AbortError') return;
        const message =
          err?.name === 'TimeoutError'
            ? err.message
            : err?.message === 'Failed to fetch'
              ? 'Cannot reach the Aria backend API. Make sure FastAPI is running and VITE_API_URL is correct.'
              : err?.message || 'Unexpected provider error communicating with the backend.';
        setErrorBanner({ type: 'api', message });
        setStatusSynced(inCallRef.current ? 'Listening' : 'Idle');
        if (inCallRef.current) armSilenceTimer();
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
      }
    },
    [
      armSilenceTimer,
      clearDebounceTimer,
      clearSilenceTimer,
      onOrdersMaybeChanged,
      setMessagesSynced,
      setStatusSynced,
      speakText,
      stopSpeaking,
    ]
  );

  // Start SpeechRecognition loop with barge-in support
  const startRecognition = useCallback(() => {
    const SpeechRecognitionCtor = getSpeechRecognitionCtor();
    if (!SpeechRecognitionCtor) return;

    stopRecognition();

    const recognition = new SpeechRecognitionCtor();
    const langMeta =
      LANGUAGE_OPTIONS.find((l) => l.value === settingsRef.current.language) ||
      LANGUAGE_OPTIONS[0];
    recognition.lang = langMeta.sttLang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      if (!inCallRef.current) return;

      let interim = '';
      let finalChunk = '';
      let latestConfidence = 0;

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const transcript = result[0]?.transcript || '';
        const conf = typeof result[0]?.confidence === 'number' ? result[0].confidence : 0;
        if (conf > 0) latestConfidence = conf;
        if (result.isFinal) {
          finalChunk += `${transcript} `;
        } else {
          interim += transcript;
        }
      }

      const combinedPreview = `${finalChunk}${interim}`.trim();
      if (!combinedPreview) return;

      // Ignore speech noise while thinking
      if (statusRef.current === 'Thinking') return;

      const last = lastSpokenRef.current;
      if (statusRef.current === 'Listening' && Date.now() - last.at < 2500 && isEcho(combinedPreview, last.text)) return;

      // Barge-in: stop speaking when interrupted by real speech, ignore light noise / echo
      if (statusRef.current === 'Speaking') {
        if (!shouldTriggerBargeIn(combinedPreview, latestConfidence, activeSpeechTextRef.current)) {
          return;
        }
        stopSpeaking();
        setStatusSynced('Listening');
      } else if (isLikelyNoise(combinedPreview, latestConfidence)) {
        return;
      }

      // Active speech resets silence timer
      silenceWarnedRef.current = false;
      armSilenceTimer();

      if (interim.trim()) {
        setInterimText(`${finalBufferRef.current} ${interim}`.trim());
      }

      // Still talking: wait before sending, so the sentence isn't split
      if (interim.trim()) clearDebounceTimer();

      if (finalChunk.trim()) {
        finalBufferRef.current = `${finalBufferRef.current} ${finalChunk}`.trim();
        setInterimText(finalBufferRef.current);

        clearDebounceTimer();
        finalDebounceRef.current = setTimeout(() => {
          // Chrome sometimes returns the same sentence twice in a row
          const utterance = finalBufferRef.current.trim().replace(/^(.{8,}?)\s+\1$/u, '$1');
          finalBufferRef.current = '';
          if (utterance && inCallRef.current) {
            processUserTurn(utterance);
          }
        }, 1100);
      }
    };

    recognition.onerror = (event) => {
      if (!inCallRef.current) return;
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setErrorBanner({
          type: 'mic',
          message:
            'Microphone access was denied. Enable mic permission in your browser settings, or use the text input box below.',
        });
        stopRecognition();
      } else if (event.error === 'no-speech' || event.error === 'aborted') {
        // Normal silence / abort cycle
      } else {
        setErrorBanner({ type: 'stt', message: `Speech recognition problem (${event.error}). Check your mic and connection, or type below.` });
      }
    };

    recognition.onend = () => {
      if (!inCallRef.current) return;
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      restartTimerRef.current = setTimeout(() => {
        if (inCallRef.current && recognitionRef.current === recognition) {
          try {
            recognition.start();
          } catch {
            // Browser may throw if already starting; ignore
          }
        }
      }, 180);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      // ignore double-start errors
    }
  }, [armSilenceTimer, clearDebounceTimer, processUserTurn, setStatusSynced, stopRecognition, stopSpeaking]);

  useEffect(() => {
    startRecognitionRef.current = startRecognition;
  }, [startRecognition]);

  // Restart recognition when language changes mid-call
  useEffect(() => {
    if (inCallRef.current && recognitionRef.current && sttSupported) {
      startRecognition();
    }
  }, [settings.language, startRecognition, sttSupported]);

  const endCall = useCallback(
    (endReason = 'user_ended') => {
      clearSilenceTimer();
      clearDebounceTimer();
      stopSpeaking();
      stopRecognition();

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }

      if (durationIntervalRef.current) {
        clearInterval(durationIntervalRef.current);
        durationIntervalRef.current = null;
      }

      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((track) => track.stop());
        micStreamRef.current = null;
      }

      const wasInCall = inCallRef.current;
      const startedAt = callStartedAtRef.current || new Date();
      const endedAt = new Date();
      const transcriptSnapshot = [...messagesRef.current];
      const handoffSnapshot = handoffRef.current;

      inCallRef.current = false;
      setInCall(false);
      setInterimText('');
      finalBufferRef.current = '';
      silenceWarnedRef.current = false;
      setStatusSynced('Idle');

      const hasUserTurn = transcriptSnapshot.some((m) => m.role === 'user');
      if (wasInCall && hasUserTurn) {
        const record = buildCallRecord({
          callNumber: nextCallNumberRef.current,
          startedAt,
          endedAt,
          transcript: transcriptSnapshot,
          handoff: handoffSnapshot,
          endReason,
          settings: settingsRef.current,
        });
        setLastCallRecord(record);
        onCallComplete?.(record);
      }
      callStartedAtRef.current = null;
    },
    [clearDebounceTimer, clearSilenceTimer, onCallComplete, setStatusSynced, stopRecognition, stopSpeaking]
  );

  useEffect(() => {
    endCallRef.current = endCall;
  }, [endCall]);

  const startCall = useCallback(async () => {
    conversationIdRef.current = globalThis.crypto?.randomUUID?.() || `aria-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setErrorBanner(null);
    setHandoff(null);
    setLastCallRecord(null);
    handoffRef.current = null;
    setMessagesSynced([]);
    setInterimText('');
    finalBufferRef.current = '';
    silenceWarnedRef.current = false;

    let micReady = false;
    if (!sttSupported) {
      setErrorBanner({
        type: 'stt',
        message:
          'Your browser does not support Web Speech recognition. Please use Chrome/Edge for voice or type in the message box below.',
      });
    } else if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micStreamRef.current = stream;
        micReady = true;
      } catch {
        setErrorBanner({
          type: 'mic',
          message:
            'Microphone permission denied. You can still test Aria using the text input fallback below.',
        });
      }
    }

    inCallRef.current = true;
    setInCall(true);
    callStartedAtRef.current = new Date();
    setCallSeconds(0);

    if (durationIntervalRef.current) clearInterval(durationIntervalRef.current);
    durationIntervalRef.current = setInterval(() => {
      if (callStartedAtRef.current) {
        setCallSeconds(Math.floor((Date.now() - callStartedAtRef.current.getTime()) / 1000));
      }
    }, 1000);

    if (micReady) {
      startRecognition();
    }

    const greeting =
      settingsRef.current.language === 'Hindi'
        ? 'नमस्ते, मैं आर्या हूँ, Aura Skincare से। आज मैं आपकी क्या मदद कर सकती हूँ?'
        : settingsRef.current.language === 'Hinglish'
          ? 'Hi! Main Aria hoon Aura Skincare se. Aaj main aapki kya help kar sakti hoon?'
          : "Hi, I'm Aria from Aura Skincare. How can I help you today?";

    setMessagesSynced([makeMessage('assistant', greeting, { systemNote: true })]);
    await speakText(greeting, {
      onAfterSpeak: () => {
        if (inCallRef.current) {
          setStatusSynced('Listening');
          armSilenceTimer();
        }
      },
    });
  }, [armSilenceTimer, setMessagesSynced, setStatusSynced, speakText, startRecognition, sttSupported]);

  const previewVoice = useCallback(async () => {
    const sample =
      settingsRef.current.language === 'Hindi'
        ? 'नमस्ते, मैं आर्या हूँ। Aura Skincare में आपका स्वागत है।'
        : "Hi, I'm Aria from Aura Skincare. Free shipping applies on orders above 499 rupees.";
    stopSpeaking();
    const sessionId = speechSessionIdRef.current;

    const ttsAudio = await requestTtsAudio({
      text: sample,
      voiceId: settingsRef.current.voiceId,
      speed: settingsRef.current.speed,
      language: settingsRef.current.language,
    });

    if (ttsAudio?.src && speechSessionIdRef.current === sessionId) {
      const audio = new Audio(ttsAudio.src);
      audio.playbackRate = Math.min(1.3, Math.max(0.7, Number(settingsRef.current.speed) || 1.0));
      activeAudioRef.current = audio;
      audio.onended = () => {
        activeAudioRef.current = null;
        ttsAudio.revoke?.();
      };
      audio.play().catch(() => {
        ttsAudio.revoke?.();
        speakWithBrowser(sample, 0, sessionId);
      });
      return;
    }

    await speakWithBrowser(sample, 0, sessionId);
  }, [speakWithBrowser, stopSpeaking]);

  const clearConversation = useCallback(() => {
    if (inCallRef.current) {
      endCall('user_ended');
    }
    setMessagesSynced([]);
    setHandoff(null);
    handoffRef.current = null;
    setErrorBanner(null);
    setInterimText('');
    setCallSeconds(0);
  }, [endCall, setMessagesSynced]);

  const dismissError = useCallback(() => setErrorBanner(null), []);
  const dismissLastCall = useCallback(() => setLastCallRecord(null), []);

  // Cleanup on unmount
  useEffect(
    () => () => {
      clearSilenceTimer();
      clearDebounceTimer();
      stopSpeaking();
      stopRecognition();
      if (abortControllerRef.current) abortControllerRef.current.abort();
      if (durationIntervalRef.current) clearInterval(durationIntervalRef.current);
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((track) => track.stop());
      }
    },
    [clearDebounceTimer, clearSilenceTimer, stopRecognition, stopSpeaking]
  );

  return {
    status,
    inCall,
    messages,
    handoff,
    interimText,
    callSeconds,
    errorBanner,
    lastCallRecord,
    ttsMode,
    availableVoices,
    sttSupported,
    startCall,
    endCall,
    sendTextMessage: (text) => processUserTurn(text, { fromTextInput: true }),
    previewVoice,
    clearConversation,
    dismissError,
    dismissLastCall,
    stopSpeaking,
  };
}
