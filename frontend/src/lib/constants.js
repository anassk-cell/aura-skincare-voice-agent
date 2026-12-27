export const SETTINGS_STORAGE_KEY = 'aria_voice_settings_v1';
export const HISTORY_STORAGE_KEY = 'aria_call_history_v1';

export const DEFAULT_SETTINGS = {
  speed: 1.0,
  tone: 'Friendly',
  voiceId: 'preset:aria-en-in',
  language: 'Auto',
  replyLength: 'Short',
  customInstructions: '',
};

export const TONE_OPTIONS = ['Friendly', 'Formal', 'Empathetic'];

export const LANGUAGE_OPTIONS = [
  { value: 'Auto', label: 'Auto-detect (reply language)', sttLang: 'en-IN', ttsLang: 'en-IN' },
  { value: 'English', label: 'English', sttLang: 'en-IN', ttsLang: 'en-IN' },
  { value: 'Hindi', label: 'Hindi', sttLang: 'hi-IN', ttsLang: 'hi-IN' },
  { value: 'Hinglish', label: 'Hinglish', sttLang: 'en-IN', ttsLang: 'en-IN' },
];

export const REPLY_LENGTH_OPTIONS = ['Short', 'Detailed'];

/**
 * Built-in voice presets that always appear in the selector even before browser
 * voices finish loading, paired with smart fallback matching to system voices.
 */
export const VOICE_PRESETS = [
  {
    id: 'preset:aria-en-in',
    label: 'Aria — Indian English (Warm)',
    lang: 'en-IN',
    preferredNames: ['Heera', 'Neerja', 'Raveena', 'Priya', 'Google हिन्दी', 'Google UK English Female', 'Samantha', 'Zira'],
    pitch: 1.03,
  },
  {
    id: 'preset:meera-hi-in',
    label: 'Meera — Hindi / Hinglish',
    lang: 'hi-IN',
    preferredNames: ['Swara', 'Lekha', 'Kalpana', 'Google हिन्दी', 'Heera', 'Neerja'],
    pitch: 1.0,
  },
  {
    id: 'preset:ananya-neutral',
    label: 'Ananya — Crisp Studio English',
    lang: 'en-GB',
    preferredNames: ['Google UK English Female', 'Libby', 'Sonia', 'Aria', 'Serena', 'Victoria', 'Karen'],
    pitch: 0.98,
  },
];

export const SILENCE_TIMEOUT_MS = 12000;

export const STARTER_PROMPTS = [
  'Check status of order ORD-101, phone ends in 4321',
  'Can I pay Cash on Delivery for a ₹2,800 order?',
  'My Rose Toner arrived broken yesterday (ORD-106, 2468)',
];

export function formatDuration(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatTime(isoOrDate) {
  const date = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function stripForSpeech(text) {
  return String(text || '')
    .replace(/[*_`#>~]+/g, '')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveSpeechVoice(voices, voiceId, language) {
  if (!Array.isArray(voices) || voices.length === 0) {
    return { voice: null, pitch: 1.0, lang: language === 'Hindi' ? 'hi-IN' : 'en-IN' };
  }

  // Direct browser voice URI match
  if (voiceId && !voiceId.startsWith('preset:')) {
    const exact = voices.find((v) => v.voiceURI === voiceId);
    if (exact) {
      return { voice: exact, pitch: 1.0, lang: exact.lang || 'en-IN' };
    }
  }

  const preset =
    VOICE_PRESETS.find((p) => p.id === voiceId) ||
    (language === 'Hindi' ? VOICE_PRESETS[1] : VOICE_PRESETS[0]);

  // If user forced Hindi language, prioritize hi-IN voice first
  const targetLang = language === 'Hindi' ? 'hi-IN' : preset.lang;

  for (const nameHint of preset.preferredNames) {
    const found = voices.find((v) =>
      v.name.toLowerCase().includes(nameHint.toLowerCase())
    );
    if (found) {
      return { voice: found, pitch: preset.pitch, lang: found.lang || targetLang };
    }
  }

  const langExact = voices.find((v) => v.lang?.toLowerCase() === targetLang.toLowerCase());
  if (langExact) return { voice: langExact, pitch: preset.pitch, lang: langExact.lang };

  const langPrefix = targetLang.split('-')[0].toLowerCase();
  const langMatch = voices.find((v) => v.lang?.toLowerCase().startsWith(langPrefix));
  if (langMatch) return { voice: langMatch, pitch: preset.pitch, lang: langMatch.lang };

  const enFallback = voices.find((v) => v.lang?.toLowerCase().startsWith('en'));
  return {
    voice: enFallback || voices[0],
    pitch: preset.pitch,
    lang: (enFallback || voices[0]).lang || 'en-IN',
  };
}
