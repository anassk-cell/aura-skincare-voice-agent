import { RotateCcw, SlidersHorizontal, Volume2 } from 'lucide-react';
import {
  LANGUAGE_OPTIONS,
  REPLY_LENGTH_OPTIONS,
  TONE_OPTIONS,
  VOICE_PRESETS,
} from '../lib/constants';
import { hasBackendTts } from '../lib/api';

export default function ControlPanel({
  settings,
  onChange,
  onReset,
  onPreviewVoice,
  availableVoices,
  ttsMode,
}) {
  const speedPct = ((settings.speed - 0.7) / (1.3 - 0.7)) * 100;

  // Always expose curated presets + up to 8 relevant browser voices (so >= 2 options always exist)
  const relevantBrowserVoices = availableVoices
    .filter((v) => /^(en|hi)/i.test(v.lang || ''))
    .slice(0, 8);

  const update = (key, value) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <aside className="bg-surface border border-gunmetal/15 rounded-2xl p-5 flex flex-col gap-5 h-fit">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-gunmetal/15">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-crimson" />
          <h2 className="text-sm font-semibold text-slate-100">Voice Controls</h2>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-gunmetal hover:text-white transition-colors"
          title="Reset all controls to default"
        >
          <RotateCcw className="w-3 h-3" />
          Reset to Default
        </button>
      </div>

      {/* Speed Slider */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <label htmlFor="aria-speed" className="text-xs font-medium text-slate-300">
            Speech Speed
          </label>
          <span className="font-mono text-xs font-semibold text-crimson bg-crimson/10 border border-crimson/25 px-2 py-0.5 rounded-md tabular-nums">
            {Number(settings.speed).toFixed(1)}x
          </span>
        </div>
        <input
          id="aria-speed"
          type="range"
          min="0.7"
          max="1.3"
          step="0.1"
          value={settings.speed}
          onChange={(e) => update('speed', parseFloat(e.target.value))}
          className="aria-slider"
          style={{
            background: `linear-gradient(to right, #E63946 ${speedPct}%, rgba(141, 153, 174, 0.25) ${speedPct}%)`,
          }}
        />
        <div className="flex justify-between text-[10px] font-mono text-gunmetal tabular-nums">
          <span>0.7x</span>
          <span>1.0x</span>
          <span>1.3x</span>
        </div>
        <p className="text-[11px] text-gunmetal/80">Applies live &amp; from next reply.</p>
      </div>

      {/* Tone Dropdown */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="aria-tone" className="text-xs font-medium text-slate-300">
          Tone
        </label>
        <select
          id="aria-tone"
          value={settings.tone}
          onChange={(e) => update('tone', e.target.value)}
          className="w-full rounded-lg bg-surface-inset border border-gunmetal/25 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-crimson/60 transition-colors"
        >
          {TONE_OPTIONS.map((tone) => (
            <option key={tone} value={tone} className="bg-surface text-slate-100">
              {tone}
            </option>
          ))}
        </select>
        <p className="text-[11px] text-gunmetal/80">Applies from next reply.</p>
      </div>

      {/* Voice Selector + Preview */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <label htmlFor="aria-voice" className="text-xs font-medium text-slate-300">
            Voice
          </label>
          <span className="text-[10px] font-mono uppercase tracking-wider text-gunmetal">
            {ttsMode === 'backend' ? 'ElevenLabs' : 'Browser TTS'}
          </span>
        </div>
        <div className="flex gap-2">
          <select
            id="aria-voice"
            value={settings.voiceId}
            onChange={(e) => update('voiceId', e.target.value)}
            className="flex-1 min-w-0 rounded-lg bg-surface-inset border border-gunmetal/25 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-crimson/60 transition-colors"
          >
            <optgroup label="Aria Presets" className="bg-surface text-slate-200">
              {VOICE_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id} className="bg-surface text-slate-100">
                  {preset.label}
                </option>
              ))}
            </optgroup>
            {relevantBrowserVoices.length > 0 && (
              <optgroup label="System Voices" className="bg-surface text-slate-200">
                {relevantBrowserVoices.map((voice) => (
                  <option key={voice.voiceURI} value={voice.voiceURI} className="bg-surface text-slate-100">
                    {voice.name} ({voice.lang})
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          <button
            type="button"
            onClick={onPreviewVoice}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-elevated border border-gunmetal/25 text-xs font-medium text-slate-100 hover:border-crimson/50 hover:text-white transition-colors"
            title="Preview selected voice and speed"
          >
            <Volume2 className="w-3.5 h-3.5 text-crimson" />
            Preview
          </button>
        </div>
        <p className="text-[11px] text-gunmetal/80">
          {hasBackendTts()
            ? 'Applies from next reply.'
            : 'Browser SpeechSynthesis fallback · Applies from next reply.'}
        </p>
      </div>

      {/* Language Selector */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="aria-language" className="text-xs font-medium text-slate-300">
          Language
        </label>
        <select
          id="aria-language"
          value={settings.language}
          onChange={(e) => update('language', e.target.value)}
          className="w-full rounded-lg bg-surface-inset border border-gunmetal/25 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-crimson/60 transition-colors"
        >
          {LANGUAGE_OPTIONS.map((lang) => (
            <option key={lang.value} value={lang.value} className="bg-surface text-slate-100">
              {lang.label}
            </option>
          ))}
        </select>
        <p className="text-[11px] text-gunmetal/80">Applies from next reply. Browser speech recognition uses a fixed locale; Hindi/Hinglish accuracy can vary by browser.</p>
      </div>

      {/* Reply Length Toggle */}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-slate-300">Reply Length</span>
        <div className="grid grid-cols-2 p-1 rounded-lg bg-surface-inset border border-gunmetal/20 gap-1">
          {REPLY_LENGTH_OPTIONS.map((opt) => {
            const active = settings.replyLength === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => update('replyLength', opt)}
                className={`py-1.5 text-xs font-medium rounded-md transition-all ${
                  active
                    ? 'bg-crimson text-white shadow-sm'
                    : 'text-gunmetal hover:text-slate-200'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-gunmetal/80">Applies from next reply.</p>
      </div>

      {/* Custom Instructions */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="aria-custom" className="text-xs font-medium text-slate-300">
          Custom Instructions
        </label>
        <textarea
          id="aria-custom"
          rows={3}
          value={settings.customInstructions}
          onChange={(e) => update('customInstructions', e.target.value)}
          placeholder="e.g., Mention 10% off above ₹999"
          className="w-full rounded-lg bg-surface-inset border border-gunmetal/25 px-3 py-2 text-xs text-slate-100 placeholder:text-gunmetal/60 focus:outline-none focus:border-crimson/60 resize-none transition-colors"
        />
        <p className="text-[11px] text-gunmetal/80">
          Applies from next reply · Brand policies can never be overridden.
        </p>
      </div>

      {/* Footer Persistence Note */}
      <div className="pt-3 border-t border-gunmetal/15 flex items-center justify-between text-[11px] text-gunmetal">
        <span>Saved automatically</span>
        <span className="font-mono text-[10px]">localStorage</span>
      </div>
    </aside>
  );
}
