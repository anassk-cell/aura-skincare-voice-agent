# Decisions (write these in your own words)
## Who uses this
## Three choices and what was rejected
Facts to draw on: Chrome STT vs Deepgram; Sarvam TTS vs browser voices; rules in cancel_order vs prompt only.
## One thing the AI got wrong and how I caught it
## What breaks first with 50 calls at once
Check: provider rate limits, in-memory sessions and orders, single server instance.
