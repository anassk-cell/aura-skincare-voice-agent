# Aria, voice support for Aura Skincare
## Run
1. Node 20.12+. Copy `.env.example` to `.env` and add your Groq and Sarvam keys.
2. `npm test`, then `npm start`, open http://localhost:3000 in Chrome. Headphones recommended.

Deploy (Render web service): build `npm install`, start `npm start`, add both keys as environment variables.

## Architecture
```mermaid
flowchart LR
  Mic --> STT[Chrome speech recognition] --> S[Node server]
  S <--> LLM[Groq LLM] 
  S --> T[Tools with rules in code]
  S --> TTS[Sarvam Bulbul v3] --> Speaker
  S --> R[Call record] --> H[Browser history]
```
## Section 4: Manager dashboard
Helps the support manager see volume, resolution share, top reasons and calls needing follow-up, without reading every transcript. (Rewrite in your own words.)

## Limitations
- Speech recognition is Chrome's. Auto mode listens in hi-IN, so English may appear in Devanagari.
- Interruption needs two or more recognised words; without headphones Aria may hear herself.
- TTS is not streamed, so the 2 second target is not guaranteed.
- Orders reset on server restart; history is per browser.
