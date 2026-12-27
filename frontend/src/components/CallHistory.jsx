import { useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  History,
  MessageSquareText,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { formatTime } from '../lib/constants';

export default function CallHistory({ history, onClearHistory }) {
  const [selectedCall, setSelectedCall] = useState(null);
  const [activeTab, setActiveTab] = useState('transcript'); // 'transcript' | 'json'
  const [copiedJson, setCopiedJson] = useState(false);

  const openCall = (call) => {
    setSelectedCall(call);
    setActiveTab('transcript');
    setCopiedJson(false);
  };

  const handleCopyJson = () => {
    if (!selectedCall) return;
    navigator.clipboard?.writeText(JSON.stringify(selectedCall, null, 2)).catch(() => {});
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 1600);
  };

  return (
    <section className="bg-surface border border-gunmetal/15 rounded-2xl overflow-hidden">
      <div className="px-5 py-3.5 border-b border-gunmetal/15 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-crimson" />
          <h2 className="text-sm font-semibold text-slate-100">Call History</h2>
          <span className="font-mono text-[11px] text-gunmetal">({history.length})</span>
        </div>

        {history.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-gunmetal hover:text-red-300 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear History
          </button>
        )}
      </div>

      {history.length === 0 ? (
        <div className="px-5 py-8 text-center">
          <p className="text-xs text-gunmetal">
            Completed calls are saved automatically here in <span className="font-mono text-slate-300">localStorage</span> as structured JSON records.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[700px]">
            <thead>
              <tr className="text-[10px] uppercase tracking-wider text-gunmetal border-b border-gunmetal/15 bg-surface-elevated/30">
                <th className="py-2.5 pl-5 pr-3 font-medium">Call ID</th>
                <th className="py-2.5 pr-3 font-medium">Time</th>
                <th className="py-2.5 pr-3 font-medium">Duration</th>
                <th className="py-2.5 pr-3 font-medium">Intent</th>
                <th className="py-2.5 pr-3 font-medium">Verified</th>
                <th className="py-2.5 pr-3 font-medium">Tools Used</th>
                <th className="py-2.5 pr-5 font-medium text-right">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gunmetal/10">
              {history.map((call) => (
                <tr
                  key={call.call_id}
                  onClick={() => openCall(call)}
                  className="cursor-pointer hover:bg-surface-elevated/55 transition-colors"
                >
                  <td className="py-3 pl-5 pr-3 font-mono font-medium text-slate-100">
                    {call.call_id}
                  </td>
                  <td className="py-3 pr-3 font-mono tabular-nums text-gunmetal">
                    {formatTime(call.timestamp)}
                  </td>
                  <td className="py-3 pr-3 font-mono tabular-nums text-slate-300">
                    {call.duration_formatted}
                  </td>
                  <td className="py-3 pr-3 text-slate-200 font-medium">{call.intent}</td>
                  <td className="py-3 pr-3">
                    {call.verified ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[10px] font-medium">
                        <ShieldCheck className="w-3 h-3" />
                        Yes
                      </span>
                    ) : (
                      <span className="text-gunmetal text-[11px]">No</span>
                    )}
                  </td>
                  <td className="py-3 pr-3">
                    <div className="flex flex-wrap gap-1">
                      {Array.isArray(call.tools_used) && call.tools_used.length > 0 ? (
                        call.tools_used.map((tool) => (
                          <span
                            key={tool}
                            className="px-1.5 py-0.5 rounded bg-surface-inset border border-gunmetal/20 font-mono text-[10px] text-slate-300"
                          >
                            {tool}
                          </span>
                        ))
                      ) : (
                        <span className="text-gunmetal/70">—</span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 pr-5 text-right">
                    {call.handoff ? (
                      <span className="inline-block px-2 py-0.5 rounded-full border border-crimson/35 bg-crimson/15 text-red-300 text-[10px] font-medium">
                        Handed Off
                      </span>
                    ) : call.resolved ? (
                      <span className="inline-block px-2 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[10px] font-medium">
                        Resolved
                      </span>
                    ) : (
                      <span className="inline-block px-2 py-0.5 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-300 text-[10px] font-medium">
                        Follow-up
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Slide-over Modal Drawer */}
      {selectedCall && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-[2px]"
          onClick={() => setSelectedCall(null)}
        >
          <div
            className="w-full max-w-xl h-full bg-surface border-l border-gunmetal/20 flex flex-col shadow-2xl animate-fade-up"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-gunmetal/15 flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-base font-semibold text-slate-100">
                    {selectedCall.call_id}
                  </span>
                  {selectedCall.handoff ? (
                    <span className="px-2 py-0.5 rounded-full border border-crimson/35 bg-crimson/15 text-red-300 text-[10px] font-medium">
                      Handed Off
                    </span>
                  ) : selectedCall.resolved ? (
                    <span className="px-2 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[10px] font-medium">
                      Resolved
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-300 text-[10px] font-medium">
                      Follow-up
                    </span>
                  )}
                </div>
                <p className="text-xs text-gunmetal mt-1">{selectedCall.summary}</p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedCall(null)}
                className="p-1.5 rounded-lg text-gunmetal hover:text-white hover:bg-surface-elevated transition-colors"
                aria-label="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Metadata Strip */}
            <div className="grid grid-cols-3 gap-2 px-5 py-3 border-b border-gunmetal/15 bg-surface-elevated/30 text-xs">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-gunmetal">Duration</div>
                <div className="font-mono text-slate-200 tabular-nums mt-0.5">
                  {selectedCall.duration_formatted}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-gunmetal">Intent</div>
                <div className="text-slate-200 mt-0.5 truncate">{selectedCall.intent}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-gunmetal">Avg Latency</div>
                <div className="font-mono text-slate-200 tabular-nums mt-0.5">
                  {typeof selectedCall.avg_latency_ms === 'number'
                    ? `${selectedCall.avg_latency_ms}ms`
                    : '—'}
                </div>
              </div>
            </div>

            {/* Tabs */}
            <div className="px-5 pt-3 border-b border-gunmetal/15 flex items-center justify-between gap-2">
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('transcript')}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors ${
                    activeTab === 'transcript'
                      ? 'border-crimson text-white'
                      : 'border-transparent text-gunmetal hover:text-slate-200'
                  }`}
                >
                  <MessageSquareText className="w-3.5 h-3.5" />
                  Transcript
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('json')}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors ${
                    activeTab === 'json'
                      ? 'border-crimson text-white'
                      : 'border-transparent text-gunmetal hover:text-slate-200'
                  }`}
                >
                  <Code2 className="w-3.5 h-3.5" />
                  Raw JSON
                </button>
              </div>

              {activeTab === 'json' && (
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="inline-flex items-center gap-1 px-2.5 py-1 mb-1.5 rounded-md border border-gunmetal/25 text-[11px] text-slate-200 hover:border-crimson/50 transition-colors"
                >
                  {copiedJson ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      Copy JSON
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5">
              {activeTab === 'transcript' ? (
                <div className="space-y-3">
                  {(selectedCall.transcript || []).map((turn, idx) => (
                    <div
                      key={`${selectedCall.call_id}-${idx}`}
                      className={`p-3 rounded-xl border text-xs ${
                        turn.role === 'user'
                          ? 'bg-navy border-gunmetal/25 ml-6'
                          : 'bg-surface-elevated border-gunmetal/15 mr-6'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1 text-[10px] text-gunmetal">
                        <span className="font-semibold text-slate-200">
                          {turn.role === 'user' ? 'User' : 'Aria'}
                        </span>
                        <div className="flex items-center gap-2 font-mono tabular-nums">
                          {typeof turn.latency_ms === 'number' && (
                            <span className="text-emerald-400">{turn.latency_ms}ms</span>
                          )}
                          <span>{formatTime(turn.timestamp)}</span>
                        </div>
                      </div>
                      <p className="text-slate-200 leading-relaxed whitespace-pre-wrap">
                        {turn.content}
                      </p>
                      {Array.isArray(turn.tools_used) && turn.tools_used.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2">
                          {turn.tools_used.map((t, i) => (
                            <span
                              key={i}
                              className="px-1.5 py-0.5 rounded bg-surface-inset border border-gunmetal/25 font-mono text-[10px] text-amber-300"
                            >
                              {t.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <pre className="p-4 rounded-xl bg-surface-inset border border-gunmetal/20 font-mono text-[11px] leading-relaxed text-slate-200 overflow-x-auto whitespace-pre-wrap break-all">
                  {JSON.stringify(selectedCall, null, 2)}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
