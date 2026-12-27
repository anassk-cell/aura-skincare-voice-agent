import { useCallback, useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import CallHistory from './components/CallHistory';
import CallPanel from './components/CallPanel';
import ControlPanel from './components/ControlPanel';
import ManagerDashboard from './components/ManagerDashboard';
import { useVoiceAgent } from './hooks/useVoiceAgent';
import { API_BASE_URL, checkHealth, fetchOrders, resetDemoOrders } from './lib/api';
import {
  DEFAULT_SETTINGS,
  HISTORY_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
} from './lib/constants';

function loadJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export default function App() {
  const [settings, setSettings] = useState(() => ({
    ...DEFAULT_SETTINGS,
    ...loadJson(SETTINGS_STORAGE_KEY, {}),
  }));
  const [history, setHistory] = useState(() => {
    const parsed = loadJson(HISTORY_STORAGE_KEY, []);
    return Array.isArray(parsed) ? parsed : [];
  });

  const [backendStatus, setBackendStatus] = useState('checking'); // checking | online | offline
  const [backendModel, setBackendModel] = useState('');

  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState('');
  const [resettingOrders, setResettingOrders] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);

  // Persist voice controls
  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage quota errors
    }
  }, [settings]);

  // Persist call history
  useEffect(() => {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // ignore
    }
  }, [history]);

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    setOrdersError('');
    try {
      const data = await fetchOrders();
      setOrders(data);
    } catch {
      setOrdersError(`Could not load orders from ${API_BASE_URL}/api/orders`);
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer;
    // Free hosting sleeps when idle: keep retrying for about two minutes
    const ping = (attempt) =>
      checkHealth()
        .then((info) => {
          if (cancelled) return;
          setBackendStatus(info?.gemini_configured === false ? 'no-key' : 'online');
          setBackendModel(info?.model || '');
          loadOrders();
        })
        .catch(() => {
          if (cancelled) return;
          if (attempt >= 12) {
            setBackendStatus('offline');
            return;
          }
          setBackendStatus('waking');
          timer = setTimeout(() => ping(attempt + 1), 5000);
        });

    ping(1);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [loadOrders]);

  const handleCallComplete = useCallback((record) => {
    setHistory((prev) => [record, ...prev]);
  }, []);

  const handleResetSettings = () => {
    setSettings({ ...DEFAULT_SETTINGS });
  };

  const handleResetOrders = async () => {
    setResettingOrders(true);
    setOrdersError('');
    try {
      const restored = await resetDemoOrders();
      setOrders(restored);
      setResetSuccess(true);
      setTimeout(() => setResetSuccess(false), 1800);
    } catch {
      setOrdersError('Failed to reset demo orders. Ensure backend is running.');
    } finally {
      setResettingOrders(false);
    }
  };

  const handleClearHistory = () => {
    setHistory([]);
  };

  const nextCallNumber = history.length + 1;

  const agent = useVoiceAgent({
    settings,
    onCallComplete: handleCallComplete,
    nextCallNumber,
    onOrdersMaybeChanged: loadOrders,
  });

  const apiPill =
    backendStatus === 'online'
      ? { dot: 'bg-emerald-400', label: backendModel ? `API Online · ${backendModel}` : 'API Online', cls: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' }
      : backendStatus === 'no-key'
        ? { dot: 'bg-amber-400', label: 'API Key Missing', cls: 'border-amber-500/30 bg-amber-500/10 text-amber-300' }
        : backendStatus === 'offline'
          ? { dot: 'bg-crimson', label: 'API Offline', cls: 'border-crimson/35 bg-crimson/10 text-red-300' }
          : backendStatus === 'waking'
            ? { dot: 'bg-amber-400', label: 'Server starting, please wait up to a minute…', cls: 'border-amber-500/30 bg-amber-500/10 text-amber-300' }
            : { dot: 'bg-gunmetal', label: 'Connecting…', cls: 'border-gunmetal/25 bg-surface text-gunmetal' };

  return (
    <div className="min-h-screen bg-navy text-slate-100">
      {/* Subtle Top Header */}
      <header className="border-b border-gunmetal/15 bg-surface/85 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-crimson/15 border border-crimson/35 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-crimson" />
            </div>
            <div className="flex items-baseline gap-2">
              <h1 className="text-sm sm:text-base font-semibold tracking-tight text-white">
                Aria
              </h1>
              <span className="text-xs text-gunmetal hidden sm:inline">
                Aura Skincare · AI Voice Support
              </span>
            </div>
          </div>

          <div
            className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full border text-[11px] font-mono ${apiPill.cls}`}
            title={`Backend URL: ${API_BASE_URL}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${apiPill.dot}`} />
            <span className="truncate max-w-[180px] sm:max-w-none">{apiPill.label}</span>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col gap-5">
        {/* Option A Bonus: Manager Dashboard KPI Strip */}
        <ManagerDashboard history={history} />

        {/* Voice Call Area + Sidebar Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8">
            <CallPanel
              status={agent.status}
              inCall={agent.inCall}
              messages={agent.messages}
              handoff={agent.handoff}
              interimText={agent.interimText}
              callSeconds={agent.callSeconds}
              errorBanner={agent.errorBanner}
              lastCallRecord={agent.lastCallRecord}
              onDismissLastCall={agent.dismissLastCall}
              onDismissError={agent.dismissError}
              onStartCall={agent.startCall}
              onEndCall={agent.endCall}
              onSendText={agent.sendTextMessage}
              onClearConversation={agent.clearConversation}
              orders={orders}
              ordersLoading={ordersLoading}
              ordersError={ordersError}
              onRefreshOrders={loadOrders}
              onResetOrders={handleResetOrders}
              resettingOrders={resettingOrders}
              resetSuccess={resetSuccess}
            />
          </div>

          <div className="lg:col-span-4 lg:sticky lg:top-[76px]">
            <ControlPanel
              settings={settings}
              onChange={setSettings}
              onReset={handleResetSettings}
              onPreviewVoice={agent.previewVoice}
              availableVoices={agent.availableVoices}
              ttsMode={agent.ttsMode}
            />
          </div>
        </div>

        {/* Option A Bonus: Call History Table + Transcript/JSON Modal */}
        <CallHistory history={history} onClearHistory={handleClearHistory} />
      </main>
    </div>
  );
}
