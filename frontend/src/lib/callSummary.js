import { formatDuration } from './constants.js';

export function inferCallIntent(transcript, toolNames, handoff) {
  if (handoff) {
    const reason = String(handoff.reason || '').toLowerCase();
    return /damag|broken|leak|glass|defect/.test(reason) ? 'Damaged Item' : 'Human Escalation';
  }
  const userText = transcript.filter((m) => m.role === 'user').map((m) => m.content.toLowerCase()).join(' ');
  if (toolNames.includes('cancel_order') || /cancel/.test(userText)) return 'Order Cancellation';
  if (/damag|broken|leak|cracked|shatter|glass/.test(userText)) return 'Damaged Item';
  if (/return|refund|exchange/.test(userText)) return 'Return / Refund';
  if (/cod|cash on delivery|shipping|delivery fee|free ship/.test(userText)) return 'Shipping / COD';
  if (toolNames.includes('get_order_details') || /order|track|status|ord-/.test(userText)) return 'Order Status';
  if (/rash|acne|allergy|pregnan|doctor|dermat|medical/.test(userText)) return 'Medical Policy';
  return 'General Inquiry';
}

export function buildCallSummary({ intent, verified, toolsUsed, handoff, transcript }) {
  const userTurns = transcript.filter((m) => m.role === 'user');
  if (handoff) return `Escalated to human support (${handoff.order_id || 'N/A'}): ${handoff.reason || intent}.`;
  const successfulCancel = transcript.some((m) => (m.tools_used || []).some((t) => t.name === 'cancel_order' && t.result?.ok));
  if (successfulCancel) return 'Customer was verified and the eligible order was cancelled successfully.';
  if (toolsUsed.includes('get_order_details') && verified) return `Customer was verified and order details were retrieved for ${intent.toLowerCase()}.`;
  if (userTurns.length) return `${intent}: ${userTurns[0].content.trim().slice(0, 72)}${userTurns[0].content.length > 72 ? '…' : ''}`;
  return 'Call ended with no customer questions.';
}

function inferCustomerSentiment(transcript) {
  const text = transcript.filter((message) => message.role === 'user').map((message) => message.content.toLowerCase()).join(' ');
  if (/angry|frustrat|upset|terrible|not happy|very bad|\blate\b|नाराज़|परेशान/.test(text)) return 'NEGATIVE';
  if (/thank you|thanks|great|perfect|awesome|shukriya|धन्यवाद|शुक्रिया/.test(text)) return 'POSITIVE';
  return 'NEUTRAL';
}

function detectLanguage(transcript) {
  const text = transcript.filter((m) => m.role === 'user').map((m) => m.content.toLowerCase()).join(' ');
  const hindi = /[\u0900-\u097F]/.test(text);
  if (hindi) return /[a-z]{3,}/.test(text.replace(/ord-?\d*/g, '')) ? 'Hinglish' : 'Hindi';
  return /\b(hai|hain|mera|meri|mujhe|kya|kar|karo|nahi|haan|kab|kahan|chahiye|aap)\b/.test(text) ? 'Hinglish' : 'English';
}

export function buildCallRecord({ callNumber, startedAt, endedAt, transcript, handoff, endReason = 'user_ended', settings = {} }) {
  const callId = `CALL-${String(callNumber).padStart(4, '0')}`;
  const durationSeconds = Math.max(1, Math.round((endedAt.getTime() - startedAt.getTime()) / 1000));
  const allToolCalls = transcript.flatMap((m) => (Array.isArray(m.tools_used) ? m.tools_used : []));
  const uniqueToolNames = [...new Set(allToolCalls.map((t) => t.name).filter(Boolean))];
  const verified = allToolCalls.some((t) => ['get_order_details', 'cancel_order'].includes(t.name) && t.result?.ok === true);
  const latencies = transcript.filter((m) => m.role === 'assistant' && typeof m.latency_ms === 'number').map((m) => m.latency_ms);
  const avgLatencyMs = latencies.length ? Math.round(latencies.reduce((sum, value) => sum + value, 0) / latencies.length) : null;
  const hasHandoff = Boolean(handoff || uniqueToolNames.includes('transfer_to_human'));
  const intent = inferCallIntent(transcript, uniqueToolNames, handoff);
  const orderCalls = allToolCalls.filter((t) => ['get_order_details', 'cancel_order'].includes(t.name));
  const unconfirmed = orderCalls.at(-1)?.result?.confirmation_required === true;
  const unverified = orderCalls.length > 0 && !verified && !orderCalls.some((t) => t.result?.status);
  const answered = transcript.some((m) => m.role === 'assistant' && typeof m.latency_ms === 'number');
  const resolved = !hasHandoff && endReason !== 'error' && answered && !unconfirmed && !unverified;
  const orderId = allToolCalls.filter((t) => t.result?.ok).map((t) => t.args?.order_id?.trim().toUpperCase()).find(Boolean) || handoff?.order_id || null;
  const summary = buildCallSummary({ intent, verified, toolsUsed: uniqueToolNames, handoff, transcript });
  const language = detectLanguage(transcript);
  const resolutionStatus = hasHandoff ? 'ESCALATED' : resolved ? 'RESOLVED' : 'NEEDS_FOLLOW_UP';
  const voiceSettings = { speed: Number(settings.speed) || 1, tone: settings.tone || 'Friendly', reply_length: settings.replyLength || 'Short' };

  return {
    call_id: callId,
    timestamp: endedAt.toISOString(),
    duration_seconds: durationSeconds,
    duration_formatted: formatDuration(durationSeconds),
    customer_intent: intent === 'Order Cancellation' ? 'CANCEL_ORDER' : intent.toUpperCase().replace(/[^A-Z0-9]+/g, '_'),
    order_id: orderId,
    customer_verified: verified,
    resolution_status: resolutionStatus,
    tools_used: uniqueToolNames,
    handed_off_to_human: hasHandoff,
    language,
    customer_sentiment: inferCustomerSentiment(transcript),
    voice_settings: voiceSettings,
    call_summary: summary,
    // UI compatibility fields
    intent,
    verified,
    handoff: hasHandoff,
    handoff_details: handoff || null,
    resolved,
    end_reason: endReason,
    avg_latency_ms: avgLatencyMs,
    summary,
    transcript: transcript.map((m) => ({ role: m.role, content: m.content, timestamp: m.timestamp, latency_ms: m.latency_ms ?? null, tools_used: m.tools_used || [] })),
  };
}
