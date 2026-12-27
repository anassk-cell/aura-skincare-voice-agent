import { useEffect, useRef, useState } from 'react';
import { Bot, ChevronDown, ChevronUp, Clock, User, Wrench } from 'lucide-react';
import { STARTER_PROMPTS, formatTime } from '../lib/constants';

function latencyBadgeClass(ms) {
  if (ms < 1500) return 'text-emerald-400 border-emerald-500/25 bg-emerald-500/10';
  if (ms < 3000) return 'text-amber-400 border-amber-500/25 bg-amber-500/10';
  return 'text-crimson border-crimson/30 bg-crimson/10';
}

function ToolCallBadge({ tool }) {
  const [open, setOpen] = useState(false);
  const failed = tool?.result && tool.result.ok === false;

  return (
    <div className="inline-flex flex-col items-start gap-1 max-w-full">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-mono transition-colors ${
          failed
            ? 'border-crimson/35 bg-crimson/10 text-red-300 hover:bg-crimson/15'
            : tool.name === 'transfer_to_human'
              ? 'border-amber-500/35 bg-amber-500/10 text-amber-300 hover:bg-amber-500/15'
              : 'border-gunmetal/25 bg-surface-elevated text-slate-200 hover:border-gunmetal/45'
        }`}
      >
        <Wrench className="w-3 h-3 shrink-0" />
        <span>{tool.name}</span>
        {open ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
      </button>

      {open && (
        <div className="w-full max-w-md rounded-lg bg-surface-inset border border-gunmetal/20 p-2.5 text-[11px] font-mono text-slate-300 overflow-x-auto animate-fade-up">
          <div className="text-gunmetal mb-1">args:</div>
          <pre className="whitespace-pre-wrap break-all text-slate-200 mb-2">
            {JSON.stringify(tool.args || {}, null, 2)}
          </pre>
          <div className="text-gunmetal mb-1">result:</div>
          <pre className="whitespace-pre-wrap break-all text-slate-300">
            {JSON.stringify(tool.result || {}, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}

export default function Transcript({ messages, status, interimText, onQuickPrompt }) {
  const bottomRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    // Scroll only the transcript box, never the whole page
    const list = listRef.current;
    list?.scrollTo({ top: list.scrollHeight, behavior: 'smooth' });
  }, [messages, status, interimText]);

  if (messages.length === 0 && !interimText && status !== 'Thinking') {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-10 text-center">
        <div className="w-11 h-11 rounded-full bg-surface-elevated border border-gunmetal/20 flex items-center justify-center mb-3">
          <Bot className="w-5 h-5 text-crimson" />
        </div>
        <p className="text-sm font-medium text-slate-200 mb-1">Ready to talk with Aria</p>
        <p className="text-xs text-gunmetal max-w-sm mb-5">
          Click <span className="text-slate-200 font-medium">Start Call</span> for hands-free voice, or try a quick prompt below using the text box.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 max-w-lg">
          {STARTER_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => onQuickPrompt?.(prompt)}
              className="text-left text-xs px-3 py-1.5 rounded-lg bg-surface-elevated border border-gunmetal/20 text-slate-300 hover:text-white hover:border-crimson/45 transition-colors"
            >
              “{prompt}”
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 min-h-[260px] max-h-[430px]">
      {messages.map((msg) => {
        const isUser = msg.role === 'user';
        return (
          <div
            key={msg.id}
            className={`flex gap-2.5 animate-fade-up ${isUser ? 'justify-end' : 'justify-start'}`}
          >
            {!isUser && (
              <div className="w-7 h-7 rounded-full bg-crimson/15 border border-crimson/35 flex items-center justify-center shrink-0 mt-0.5">
                <Bot className="w-3.5 h-3.5 text-crimson" />
              </div>
            )}

            <div className={`flex flex-col gap-1.5 max-w-[85%] sm:max-w-[78%] ${isUser ? 'items-end' : 'items-start'}`}>
              <div className="flex items-center gap-2 text-[11px] text-gunmetal px-0.5">
                <span className="font-medium text-slate-300">{isUser ? 'You' : 'Aria'}</span>
                <span className="font-mono tabular-nums">{formatTime(msg.timestamp)}</span>
                {!isUser && typeof msg.latency_ms === 'number' && (
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded border font-mono text-[10px] tabular-nums ${latencyBadgeClass(
                      msg.latency_ms
                    )}`}
                    title="Backend Gemini response latency"
                  >
                    <Clock className="w-2.5 h-2.5" />
                    {msg.latency_ms}ms
                  </span>
                )}
              </div>

              <div
                className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                  isUser
                    ? 'bg-navy border border-gunmetal/25 text-slate-100 rounded-tr-sm'
                    : msg.systemNote
                      ? 'bg-surface-elevated/80 border border-dashed border-gunmetal/25 text-slate-300 rounded-tl-sm'
                      : 'bg-surface-elevated border border-gunmetal/15 text-slate-100 rounded-tl-sm'
                }`}
              >
                {msg.content}
              </div>

              {!isUser && Array.isArray(msg.tools_used) && msg.tools_used.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {msg.tools_used.map((tool, idx) => (
                    <ToolCallBadge key={`${msg.id}-tool-${idx}`} tool={tool} />
                  ))}
                </div>
              )}
            </div>

            {isUser && (
              <div className="w-7 h-7 rounded-full bg-surface-elevated border border-gunmetal/25 flex items-center justify-center shrink-0 mt-0.5">
                <User className="w-3.5 h-3.5 text-gunmetal" />
              </div>
            )}
          </div>
        );
      })}

      {interimText && (
        <div className="flex justify-end gap-2.5 opacity-75 animate-fade-up">
          <div className="flex flex-col items-end gap-1 max-w-[80%]">
            <span className="text-[11px] text-emerald-400 font-medium px-0.5">Listening…</span>
            <div className="rounded-2xl rounded-tr-sm px-3.5 py-2 text-sm italic border border-emerald-500/30 bg-emerald-500/10 text-emerald-100">
              {interimText}
            </div>
          </div>
        </div>
      )}

      {status === 'Thinking' && (
        <div className="flex items-center gap-2.5 animate-fade-up">
          <div className="w-7 h-7 rounded-full bg-amber-500/15 border border-amber-500/35 flex items-center justify-center shrink-0">
            <Bot className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm px-3.5 py-2.5 bg-surface-elevated border border-amber-500/25 text-xs text-amber-300">
            <span className="flex gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-bounce" style={{ animationDelay: '300ms' }} />
            </span>
            <span>Aria is thinking…</span>
          </div>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
}
