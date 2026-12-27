import { useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Copy,
  Headphones,
  Loader2,
  Mic,
  Package,
  Phone,
  PhoneOff,
  RotateCcw,
  Send,
  Trash2,
  X,
  Check,
} from 'lucide-react';
import Transcript from './Transcript';
import { formatDuration } from '../lib/constants';

const STATUS_STYLES = {
  Idle: {
    badge: 'bg-gunmetal/15 text-gunmetal border-gunmetal/25',
    dot: 'bg-gunmetal',
    ring: '',
  },
  Listening: {
    badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
    dot: 'bg-emerald-400',
    ring: 'animate-pulse-ring border-emerald-400/50',
  },
  Thinking: {
    badge: 'bg-amber-500/15 text-amber-400 border-amber-500/35',
    dot: 'bg-amber-400 animate-pulse',
    ring: 'animate-pulse border-amber-400/40',
  },
  Speaking: {
    badge: 'bg-crimson/15 text-red-300 border-crimson/40',
    dot: 'bg-crimson',
    ring: 'animate-pulse-ring border-crimson/55',
  },
};

function orderStatusBadge(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'processing') return 'text-amber-300 bg-amber-500/10 border-amber-500/30';
  if (s === 'cancelled') return 'text-red-300 bg-crimson/10 border-crimson/30';
  if (s.includes('delivered')) return 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30';
  return 'text-slate-200 bg-surface-elevated border-gunmetal/25';
}

export default function CallPanel({
  status,
  inCall,
  messages,
  handoff,
  interimText,
  callSeconds,
  errorBanner,
  lastCallRecord,
  onDismissLastCall,
  onDismissError,
  onStartCall,
  onEndCall,
  onSendText,
  onClearConversation,
  orders,
  ordersLoading,
  ordersError,
  onRefreshOrders,
  onResetOrders,
  resettingOrders,
  resetSuccess,
}) {
  const [textInput, setTextInput] = useState('');
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [showCallJson, setShowCallJson] = useState(false);
  const [copiedCallJson, setCopiedCallJson] = useState(false);

  const style = STATUS_STYLES[status] || STATUS_STYLES.Idle;

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = textInput.trim();
    if (!trimmed) return;
    setTextInput('');
    onSendText(trimmed);
  };

  const handleCopyOrder = (order) => {
    const snippet = `Order ${order.order_id}, phone last 4 digits ${order.phone_last_4}`;
    navigator.clipboard?.writeText(snippet).catch(() => {});
    setCopiedId(order.order_id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Main Voice Call Card */}
      <section className="bg-surface border border-gunmetal/15 rounded-2xl overflow-hidden flex flex-col">
        {/* Call Header */}
        <div className="px-5 py-4 border-b border-gunmetal/15 flex flex-wrap items-center justify-between gap-3 bg-surface-elevated/40">
          <div className="flex items-center gap-3.5">
            {/* Avatar Orb + Live Status Ring */}
            <div className="relative flex items-center justify-center w-11 h-11">
              {style.ring && (
                <span className={`absolute inset-0 rounded-full border-2 ${style.ring}`} />
              )}
              <div className="relative w-11 h-11 rounded-full bg-surface-inset border border-gunmetal/25 flex items-center justify-center">
                {status === 'Speaking' ? (
                  <div className="flex items-end gap-[3px] h-4" aria-hidden="true">
                    <span className="w-[3px] h-full bg-crimson rounded-full origin-bottom animate-eq-bar-1" />
                    <span className="w-[3px] h-full bg-crimson rounded-full origin-bottom animate-eq-bar-2" />
                    <span className="w-[3px] h-full bg-crimson rounded-full origin-bottom animate-eq-bar-3" />
                    <span className="w-[3px] h-full bg-crimson rounded-full origin-bottom animate-eq-bar-4" />
                  </div>
                ) : status === 'Listening' ? (
                  <Mic className="w-4 h-4 text-emerald-400" />
                ) : status === 'Thinking' ? (
                  <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
                ) : (
                  <Headphones className="w-4 h-4 text-gunmetal" />
                )}
              </div>
            </div>

            <div className="flex flex-col">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-sm font-semibold text-slate-100">Aria · Aura Skincare</h2>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-medium ${style.badge}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                  {status}
                </span>
              </div>
              <div className="flex items-center gap-2.5 mt-0.5 text-xs text-gunmetal">
                <span className="font-mono tabular-nums">{formatDuration(callSeconds)}</span>
                <span>·</span>
                <span className="truncate">
                  {inCall
                    ? 'Hands-free active · Barge-in ready'
                    : 'Start a call or type below'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={onClearConversation}
                className="p-2 rounded-lg border border-gunmetal/20 text-gunmetal hover:text-slate-100 hover:border-gunmetal/40 transition-colors"
                title="Clear current transcript"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            {!inCall ? (
              <button
                type="button"
                onClick={onStartCall}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition-colors shadow-sm"
              >
                <Phone className="w-4 h-4" />
                Start Call
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onEndCall('user_ended')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-crimson hover:bg-red-600 text-white text-sm font-medium transition-colors shadow-sm"
              >
                <PhoneOff className="w-4 h-4" />
                End Call
              </button>
            )}
          </div>
        </div>

        {/* Error Banner */}
        {errorBanner && (
          <div className="mx-4 mt-3 px-3.5 py-2.5 rounded-lg bg-crimson/10 border border-crimson/35 flex items-start justify-between gap-3 animate-fade-up">
            <div className="flex items-start gap-2.5 text-xs text-red-200">
              <AlertCircle className="w-4 h-4 text-crimson shrink-0 mt-0.5" />
              <span>{errorBanner.message}</span>
            </div>
            <button
              type="button"
              onClick={onDismissError}
              className="text-red-300/70 hover:text-white transition-colors"
              aria-label="Dismiss error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Prominent Handoff Card */}
        {handoff && (
          <div className="mx-4 mt-3 p-4 rounded-xl bg-surface-inset border-2 border-crimson/55 animate-fade-up">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-crimson animate-pulse" />
                <span className="text-xs font-semibold uppercase tracking-wider text-crimson">
                  Human Handoff Triggered
                </span>
              </div>
              <div className="flex items-center gap-2">
                {handoff.priority && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase border ${
                      handoff.priority === 'high'
                        ? 'border-crimson/40 bg-crimson/15 text-red-300'
                        : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                    }`}
                  >
                    {handoff.priority} priority
                  </span>
                )}
                {handoff.ticket_id && (
                  <span className="font-mono text-[11px] text-gunmetal">{handoff.ticket_id}</span>
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-gunmetal mb-0.5">Customer</div>
                <div className="text-slate-100 font-medium">{handoff.customer || '—'}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-gunmetal mb-0.5">Order ID</div>
                <div className="font-mono text-slate-100 font-medium">{handoff.order_id || 'N/A'}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-gunmetal mb-0.5">Reason</div>
                <div className="text-amber-300 font-medium">{handoff.reason || '—'}</div>
              </div>
            </div>
            {handoff.summary && (
              <div className="mt-3 pt-2.5 border-t border-gunmetal/15 text-xs text-slate-300 leading-relaxed">
                <span className="text-gunmetal mr-1.5">Summary:</span>
                {handoff.summary}
              </div>
            )}
          </div>
        )}

        {/* Live Transcript */}
        <Transcript
          messages={messages}
          status={status}
          interimText={interimText}
          onQuickPrompt={(prompt) => onSendText(prompt)}
        />

        {/* Text Input Fallback */}
        <form
          onSubmit={handleSubmit}
          className="px-4 py-3 border-t border-gunmetal/15 bg-surface-elevated/35 flex items-center gap-2.5"
        >
          <input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Type a message if your mic is unavailable (English, Hindi, or Hinglish)…"
            className="flex-1 min-w-0 rounded-lg bg-surface-inset border border-gunmetal/25 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-gunmetal/65 focus:outline-none focus:border-crimson/60 transition-colors"
            disabled={status === 'Thinking'}
          />
          <button
            type="submit"
            disabled={!textInput.trim() || status === 'Thinking'}
            className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-crimson hover:bg-red-600 disabled:bg-surface-elevated disabled:text-gunmetal/60 disabled:border disabled:border-gunmetal/15 text-white text-sm font-medium transition-colors"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </section>

      {/* Post-Call Summary Card (Tools Used + JSON Call Record) */}
      {!inCall && lastCallRecord && (
        <section className="bg-surface border border-emerald-500/25 rounded-2xl p-4 animate-fade-up">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="font-mono text-xs font-semibold text-emerald-400">
                {lastCallRecord.call_id} Saved
              </span>
              <span className="text-[11px] text-gunmetal font-mono tabular-nums">
                {lastCallRecord.duration_formatted}
              </span>
              <span className="px-2 py-0.5 rounded border border-gunmetal/25 bg-surface-elevated text-[11px] text-slate-200">
                {lastCallRecord.intent}
              </span>
              {lastCallRecord.handoff ? (
                <span className="px-2 py-0.5 rounded-full border border-crimson/35 bg-crimson/15 text-red-300 text-[10px] font-medium">
                  Handed Off
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[10px] font-medium">
                  {lastCallRecord.resolved ? 'Resolved' : 'Ended'}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(JSON.stringify(lastCallRecord, null, 2)).catch(() => {});
                  setCopiedCallJson(true);
                  setTimeout(() => setCopiedCallJson(false), 1500);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-gunmetal/25 text-[11px] text-slate-200 hover:border-crimson/50 transition-colors"
              >
                {copiedCallJson ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                {copiedCallJson ? 'Copied' : 'Copy JSON'}
              </button>
              <button
                type="button"
                onClick={() => setShowCallJson((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-gunmetal/25 text-[11px] text-slate-200 hover:border-gunmetal/50 transition-colors"
              >
                {showCallJson ? 'Hide JSON' : 'View JSON'}
                {showCallJson ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={onDismissLastCall}
                className="p-1 rounded text-gunmetal hover:text-white transition-colors"
                aria-label="Dismiss post-call summary"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-gunmetal">Tools used:</span>
            {lastCallRecord.tools_used.length > 0 ? (
              lastCallRecord.tools_used.map((tool) => (
                <span
                  key={tool}
                  className="px-2 py-0.5 rounded bg-surface-inset border border-gunmetal/25 font-mono text-[11px] text-amber-300"
                >
                  {tool}
                </span>
              ))
            ) : (
              <span className="text-gunmetal/75 text-[11px]">None</span>
            )}
          </div>

          {showCallJson && (
            <pre className="mt-3 p-3 rounded-xl bg-surface-inset border border-gunmetal/20 font-mono text-[11px] text-slate-300 overflow-x-auto max-h-60 whitespace-pre-wrap break-all">
              {JSON.stringify(lastCallRecord, null, 2)}
            </pre>
          )}
        </section>
      )}

      {/* Collapsible Sample Orders Helper Box */}
      <section className="bg-surface border border-gunmetal/15 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setOrdersOpen((o) => {
                const next = !o;
                if (next) onRefreshOrders?.();
                return next;
              });
            }}
            className="flex items-center gap-2 text-left flex-1 min-w-0 group"
          >
            <Package className="w-4 h-4 text-gunmetal group-hover:text-slate-200 transition-colors shrink-0" />
            <span className="text-xs font-semibold text-slate-200 group-hover:text-white transition-colors">
              Sample Orders Helper Box
            </span>
            <span className="font-mono text-[11px] text-gunmetal">
              ({orders.length})
            </span>
            {ordersOpen ? (
              <ChevronUp className="w-4 h-4 text-gunmetal ml-auto shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-gunmetal ml-auto shrink-0" />
            )}
          </button>

          <button
            type="button"
            onClick={onResetOrders}
            disabled={resettingOrders}
            className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface-elevated border border-gunmetal/20 text-[11px] font-medium text-slate-200 hover:border-crimson/50 hover:text-white disabled:opacity-50 transition-colors"
            title="Restore mock orders to initial state (POST /api/reset)"
          >
            {resettingOrders ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : resetSuccess ? (
              <Check className="w-3 h-3 text-emerald-400" />
            ) : (
              <RotateCcw className="w-3 h-3 text-crimson" />
            )}
            <span>{resetSuccess ? 'Reset Done' : 'Reset Demo Data'}</span>
          </button>
        </div>

        {ordersOpen && (
          <div className="border-t border-gunmetal/15 px-4 py-3 overflow-x-auto animate-fade-up">
            {ordersError ? (
              <p className="text-xs text-red-300 py-2">{ordersError}</p>
            ) : ordersLoading ? (
              <p className="text-xs text-gunmetal py-2">Loading sample orders from backend…</p>
            ) : orders.length === 0 ? (
              <p className="text-xs text-gunmetal py-2">No orders available.</p>
            ) : (
              <table className="w-full text-left border-collapse text-xs min-w-[600px]">
                <thead>
                  <tr className="text-[10px] uppercase tracking-wider text-gunmetal border-b border-gunmetal/15">
                    <th className="py-2 pr-3 font-medium">Order</th>
                    <th className="py-2 pr-3 font-medium">Customer</th>
                    <th className="py-2 pr-3 font-medium">Last 4</th>
                    <th className="py-2 pr-3 font-medium">Item</th>
                    <th className="py-2 pr-3 font-medium">Total</th>
                    <th className="py-2 pr-3 font-medium">Mode</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 text-right font-medium">Copy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gunmetal/10">
                  {orders.map((order) => (
                    <tr key={order.order_id} className="hover:bg-surface-elevated/40 transition-colors">
                      <td className="py-2 pr-3 font-mono font-medium text-slate-100">{order.order_id}</td>
                      <td className="py-2 pr-3 text-slate-300">{order.customer_name}</td>
                      <td className="py-2 pr-3 font-mono text-emerald-400">{order.phone_last_4}</td>
                      <td className="py-2 pr-3 text-slate-300 max-w-[180px] truncate" title={order.item}>
                        {order.item}
                      </td>
                      <td className="py-2 pr-3 font-mono tabular-nums text-slate-200">
                        {order.amount_display || `₹${order.amount}`}
                      </td>
                      <td className="py-2 pr-3 text-gunmetal">{order.payment_method}</td>
                      <td className="py-2 pr-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border text-[10px] font-medium whitespace-nowrap ${orderStatusBadge(
                            order.status
                          )}`}
                        >
                          {order.status}
                        </span>
                      </td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleCopyOrder(order)}
                          className="p-1 rounded text-gunmetal hover:text-white transition-colors"
                          title="Copy order ID & last 4 digits"
                        >
                          {copiedId === order.order_id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
