# Aria — Aura Skincare AI Voice Agent

**Live app:** https://aura-skincare-voice-agent-gamma.vercel.app/ (use Chrome)

The backend runs on a free server that sleeps when idle, so the first load can take about a minute.

**Current limits:** Auto mode does not reliably recognise spoken Hindi (select Hindi instead), replies can take longer than 2 seconds, and voices depend on the browser and computer.

A browser-based customer-support voice agent and manager control panel built for the DataStraw AI + Tech Intern assessment. Aria handles mock Aura Skincare support questions, looks up verified orders, cancels eligible orders only after confirmation, and creates a simulated human handoff when needed.

## What it includes

- Browser microphone input using the Web Speech API, with a text-input fallback.
- Gemini-powered conversation and function calling through a FastAPI backend.
- English, Hindi, Hinglish and Auto response modes (Auto is model-led language matching; browser speech recognition locale remains browser-dependent).
- Manager controls for speed, tone, voice, language, reply length and custom instructions.
- Policy-first prompts plus server-side order verification, cancellation status checks and explicit-confirmation gating.
- Live transcript, tool results, simulated human handoff, call history and a manager dashboard.
- Option A: Manager dashboard showing calls, resolution share, common intents and follow-up workload.

## Architecture

```mermaid
flowchart TD
  A[Chrome browser] --> B[React voice interface]
  B --> C[Web Speech API: speech-to-text]
  B --> D[FastAPI /api/chat]
  D --> E[Gemini model]
  E -->|Function call| F[Validated Python tools]
  F --> G[In-memory mock orders]
  G --> F
  F -->|Tool result| E
  E -->|Reply| D
  D --> B
  B --> H[Browser SpeechSynthesis]
  B --> I[localStorage: settings and call history]
```

## Requirements

- Python 3.10+
- Node.js 18+
- A Gemini API key
- Chrome or Edge for the browser speech-recognition API; support varies by browser and operating system

## Local setup

### 1. Backend

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Add your Gemini key to `backend/.env`:

```env
GEMINI_API_KEY=your_real_key_here
GEMINI_MODEL=gemini-3.8-flash
ALLOWED_ORIGINS=http://localhost:5173
```

Start the API:

```powershell
uvicorn app:app --reload --host 127.0.0.1 --port 8000
```

Check `http://127.0.0.1:8000/api/health`.

### 2. Frontend

Open a second terminal:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`). Allow microphone access to test voice. If microphone access is unavailable, use the text input.

## Demo order test data

The sample order IDs and phone suffixes are displayed in the in-app testing helper. Do not use real customer data. Use the Reset demo data button to restore the initial mock records.

## Automated backend tests

From the `backend` directory, with dependencies installed:

```powershell
python -m unittest discover -s tests -v
```

The tests cover matching order verification, incorrect phone digits, explicit cancellation confirmation, Processing-only cancellation, reset behavior and human handoff payloads.

## Deployment notes

- Deploy the FastAPI backend and React frontend separately, or use a platform that supports both services.
- Set `GEMINI_API_KEY` and `GEMINI_MODEL` as backend environment variables. Never put secrets in `VITE_*` variables or browser code.
- Set `ALLOWED_ORIGINS` to the exact public frontend origin(s), comma-separated. Do not leave wildcard CORS in production.
- Set frontend `VITE_API_URL` to the public backend base URL, without a trailing slash.
- Keep the mock dataset clearly labelled as demo data. Orders and cancellation state are in process memory and reset when the backend restarts; this is not a production order system.
- Call history and settings are stored in the current browser's localStorage and do not sync across devices or users.

## Known limitations (be transparent in the interview)

1. Speech recognition and speech synthesis are browser-provided; available voices, language quality, interruption behavior and permissions differ by device/browser.
2. The Auto language option asks Gemini to match the latest user turn; it is not a dedicated acoustic language-identification service. The browser speech recognizer uses a configured locale, so mixed Hindi-English recognition may vary. Browser speech recognition uses a configured locale, so mixed Hindi-English recognition may vary.
3. Response latency returned by the backend measures API processing time, not the full end-to-end interval from the end of customer speech to the first audible word.
4. Mock orders are in-memory and call history is browser-local. Multi-instance persistence, authentication, rate limiting and production-grade audit storage are out of scope for this assessment demo.
5. Human handoff creates a simulated ticket card; it does not contact a real support team.
6. The manager dashboard uses only locally stored call records. A call needs follow-up when verification failed, a cancellation was left unconfirmed or no answer was given. This is a heuristic, not a quality score.

## Assessment choice

**Option A — Manager dashboard.** It helps an Aura support manager quickly understand call volume, the most common customer reasons, verified resolutions and cases that need a human follow-up. I chose it because it makes the call history useful for day-to-day support operations without adding a second partially implemented workflow.
