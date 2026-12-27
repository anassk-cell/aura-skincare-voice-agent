const rawBase = import.meta.env.VITE_API_URL || 'http://localhost:8000';
export const API_BASE_URL = rawBase.replace(/\/+$/, '');

// Optional: only used if a backend ElevenLabs TTS endpoint is configured via VITE_TTS_ENDPOINT
const TTS_ENDPOINT = (import.meta.env.VITE_TTS_ENDPOINT || '').trim();

export function hasBackendTts() {
  return Boolean(TTS_ENDPOINT);
}

/**
 * Fetch wrapper with a hard timeout (chained with optional caller AbortSignal)
 * so a slow or hung provider can never freeze the voice loop.
 */
async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const externalSignal = options.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (timedOut) {
      const timeoutErr = new Error(
        `Request timed out after ${Math.round(timeoutMs / 1000)}s. The AI provider or backend took too long to respond.`
      );
      timeoutErr.name = 'TimeoutError';
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

async function parseErrorDetail(response) {
  try {
    const data = await response.json();
    if (typeof data?.detail === 'string') return data.detail;
    if (typeof data?.error === 'string') return data.error;
    if (typeof data?.message === 'string') return data.message;
  } catch {
    // ignore JSON parse errors
  }
  return `Request failed with status ${response.status}`;
}

export async function checkHealth() {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/health`,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
    },
    6000
  );
  if (!response.ok) {
    throw new Error(await parseErrorDetail(response));
  }
  return response.json();
}

export async function fetchOrders() {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/orders`,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
    },
    6000
  );
  if (!response.ok) {
    throw new Error(await parseErrorDetail(response));
  }
  const data = await response.json();
  return Array.isArray(data?.orders) ? data.orders : [];
}

export async function resetDemoOrders() {
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/reset`,
    {
      method: 'POST',
      headers: { Accept: 'application/json' },
    },
    6000
  );
  if (!response.ok) {
    throw new Error(await parseErrorDetail(response));
  }
  const data = await response.json();
  return Array.isArray(data?.orders) ? data.orders : [];
}

/**
 * Matches FastAPI backend contract:
 * POST /api/chat
 * Body: { messages: [{ role, content }], config: { tone, language, reply_length, custom_instructions } }
 * Returns: { reply, latency_ms, tools_used, handoff }
 */
export async function sendChat({ conversationId, messages, config, signal }) {
  const payload = {
    conversation_id: conversationId,
    messages: messages.map((m) => ({
      role: m.role,
      content: m.content,
    })),
    config: {
      tone: config.tone || 'Friendly',
      language: config.language || 'Auto',
      reply_length: config.replyLength || 'Short',
      custom_instructions: config.customInstructions || '',
    },
  };

  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/chat`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal,
    },
    25000
  );

  if (!response.ok) {
    const detail = await parseErrorDetail(response);
    throw new Error(
      response.status >= 500
        ? `Provider error (${response.status}): ${detail}`
        : detail
    );
  }

  return response.json();
}

/**
 * Optional backend TTS adapter (supports raw audio bytes, base64 JSON, or audio URL).
 * Returns { src, revoke } or null if unavailable so the caller seamlessly falls back to speechSynthesis.
 */
export async function requestTtsAudio({ text, voiceId, speed, language, signal }) {
  if (!TTS_ENDPOINT) return null;

  const url = TTS_ENDPOINT.startsWith('http')
    ? TTS_ENDPOINT
    : `${API_BASE_URL}${TTS_ENDPOINT.startsWith('/') ? '' : '/'}${TTS_ENDPOINT}`;

  try {
    const response = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          voice_id: voiceId,
          speed,
          language,
        }),
        signal,
      },
      6000
    );

    if (!response.ok) return null;

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (contentType.startsWith('audio/')) {
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      return { src: objectUrl, revoke: () => URL.revokeObjectURL(objectUrl) };
    }

    const data = await response.json();
    if (data?.audio_url || data?.url) {
      return { src: data.audio_url || data.url, revoke: () => {} };
    }
    const base64 = data?.audio_base64 || data?.audio;
    if (base64) {
      const mime = data?.content_type || 'audio/mpeg';
      const src = base64.startsWith('data:') ? base64 : `data:${mime};base64,${base64}`;
      return { src, revoke: () => {} };
    }
    return null;
  } catch {
    return null;
  }
}
