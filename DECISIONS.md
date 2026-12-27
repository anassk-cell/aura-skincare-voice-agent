# DECISIONS — Aria / Aura Skincare

## Who this helps
Aria serves Aura Skincare customers who need quick answers about orders, delivery, returns and cancellations. The manager view helps a support lead review call outcomes, identify common reasons and find cases that need a human follow-up.

## Three decisions and what I rejected

1. **React + FastAPI + Gemini function calling.** I kept the model call and business tools on the backend so the API key and order rules are not exposed in browser code. I rejected direct browser-to-model requests because they would expose credentials and make policy enforcement harder.
2. **Explicit Python validation for order actions.** Order lookup verifies both the order ID and phone suffix. Cancellation is restricted in code to verified Processing orders and requires an explicit confirmation flag, with the chat endpoint also checking a short-lived server-side pending confirmation tied to the conversation ID. This avoids trusting client-supplied transcript text to authorize cancellation. I rejected relying only on prompt instructions because a model can misinterpret a request.
3. **Browser speech APIs for the demo.** SpeechRecognition and SpeechSynthesis avoid requiring a paid telephony stack and keep the evaluator experience simple in Chrome. I rejected adding a second external voice provider because it would increase setup and credential risk for a short assessment. Browser voice availability and language quality remain platform-dependent.

## One AI-generated mistake and how I caught it
An AI-assisted edit left an incorrectly indented block in `backend/app.py`, which prevented Python from importing the application. I caught it by compiling the backend with `python -m py_compile` before packaging. I then rewrote the tool-call loop and added unit tests around verification and cancellation rather than trusting the prompt or a successful ZIP creation.

## What would break first with 50 simultaneous calls
The in-memory mock order dictionary and synchronous API request path are the first scalability limits. Concurrent writes could race, process restarts lose order changes, and each request can wait on a model response. For a real deployment I would move orders and call records to a transactional database, add per-order locking/atomic state transitions, use async provider calls with bounded concurrency and queueing, add rate limits/timeouts/retries, and monitor provider latency and error rates.

## Honest trade-offs
- The Auto option is prompt-level language matching, not a dedicated language detector.
- Browser speech APIs vary by browser and operating system; voice presets map to available system voices and are not guaranteed to sound identical everywhere.
- Backend latency is provider/API processing time; end-to-end speech latency still needs browser-side measurement.
- Handoff is simulated and does not create a real support ticket.
- Mock orders are in memory; call history and settings are local to one browser.
