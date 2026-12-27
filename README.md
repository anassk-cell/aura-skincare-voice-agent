# Aria: voice support agent for Aura Skincare

**Live app:** ADD-YOUR-RENDER-LINK (use Chrome; headphones recommended)

The app runs on a free server that sleeps when idle, so the first load can take about a minute.

## What it does
- Hands-free voice calls in English, Hindi and Hinglish, with a typing fallback
- Order lookup after matching the order ID and last 4 phone digits
- Cancellation only for Processing orders, after a clear yes
- Handoff card for damaged items and requests for a person (simulated)
- Controls for speed, tone, voice, language, reply length and custom instructions
- Call record, call history and a manager dashboard

## Setup
1. Install Node 20.12 or newer.
2. Copy `.env.example` to `.env` and add `GROQ_API_KEY` and `SARVAM_API_KEY`.
3. Run `npm test`, then `npm start`.
4. Open http://localhost:3000 in Chrome.

## Deploy (Render web service)
Build command `npm install`, start command `npm start`, and set both API keys as environment variables.

## Architecture
```mermaid
flowchart LR
  Mic --> STT[Chrome speech recognition] --> S[Node server]
  S <--> LLM[Groq LLM]
  S --> T[Order tools with rules in code]
  S --> TTS[Sarvam Bulbul v3] --> Speaker
  S --> R[Call record] --> H[Browser history]
```

## Section 4: Manager dashboard
It helps the support manager see how many calls were handled, how many were resolved, the top reasons and which calls need follow-up. I chose it because the manager can spot problem calls without reading every transcript.

## Limitations
- Speech recognition is Chrome's and needs an internet connection. Auto mode listens in Hindi, so English may appear in Devanagari.
- Replies can take longer than 2 seconds, especially when a tool is used.
- Interrupting needs two or more words, or "stop" or "wait". Without headphones Aria may hear herself.
- Aria cannot arrange returns or refunds. The check that blocks such promises in her replies only catches some wordings.
- Orders and active calls are held in memory and reset when the server restarts. Call history is stored per browser.
