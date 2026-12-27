# Decisions

## Who uses this
(Your answer: who calls Aria, and who at Aura checks the calls?)

## Three choices and what I rejected
1. Speech recognition: Chrome, rather than a service such as Deepgram.
   (Why? What did it cost you?)
2. Voice: Sarvam Bulbul v3, rather than browser voices.
   (Why?)
3. Rules: enforced in the order tools, rather than only in the prompt.
   (Why?)

## One thing the AI got wrong and how I caught it
Fact: Aria promised a return pickup, label and refund that no tool can do.
(How did you notice it? What was changed? What can still slip through?)

## What would break first with 50 calls at once
Facts to check: Groq and Sarvam rate limits, one server instance, orders and calls held in memory.
(Which one do you think fails first, and why?)
