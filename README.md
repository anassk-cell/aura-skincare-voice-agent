# Aria: voice support agent for Aura Skincare
 
**Live app:** https://aura-skincare-voice-agent-1-uzsb.onrender.com/
 
Use Chrome, preferably with headphones. The free server sleeps when idle, so the first load can take about a minute.
 
## What it does
- Hands-free voice calls in English, Hindi and Hinglish, with typing as a fallback
- Shows order details only after the order ID and last 4 phone digits match
- Cancels only Processing orders, after a clear yes (checked in code)
- Shows a handoff card for damaged items or requests for a human (simulated)
- Controls for speed, tone, voice, language, reply length and custom instructions
- Call records, call history and a manager dashboard
 
## Test orders
| Order | Phone digits | Status | Try |
|---|---|---|---|
| ORD-101 | 4321 | Out for Delivery | "Where is my order?" |
| ORD-103 | 1177 | Processing | "Cancel my order", then "Yes" |
| ORD-105 | 7345 | Shipped | Cancellation is refused |
| ORD-106 | 2468 | Delivered | "It arrived broken" |
 
## Setup
1. Install Node.js 20.12 or newer.
2. Copy `.env.example` to `.env` and add `GROQ_API_KEY` and `SARVAM_API_KEY`.
3. Run `npm test`, then `npm start`.
4. Open http://localhost:3000 in Chrome.
 
To deploy on Render, create a web service with build command `npm install`, start command `npm start`, and both keys as environment variables.
 
## Architecture
```mermaid
flowchart LR
  Mic[Microphone] --> VAD[Volume-based speech detection]
  VAD --> STT[Whisper on Groq]
  STT --> S[Node server]
  S <--> LLM[LLM on Groq]
  S <--> T[Order tools with rules in code]
  S --> TTS[Sarvam Bulbul v3] --> Speaker
  S --> R[Call record] --> H[History in browser]
```
 
## Extra feature: manager dashboard
It is for Aura's support manager. It shows calls handled, the share resolved, top call reasons and calls needing follow-up.
I chose it so the manager can find problem calls without reading every transcript.
 
## Limitations and what is missing
- Speech detection uses microphone volume, so loud noise can be taken as speech, and the first moment of an interruption can be lost.
- Without headphones, Aria may hear her own voice.
- Replies can take longer than 2 seconds, especially when a tool is used.
- There is no rate limit on the APIs. A call locks after 3 wrong phone-digit attempts, but a new call resets the count.
- In Auto mode the silence check-in is in English or Hindi.
- The check that blocks false promises (returns, refunds) catches only some wordings.
- Orders and active calls are held in memory and reset when the server restarts. Call history is stored per browser.
 
