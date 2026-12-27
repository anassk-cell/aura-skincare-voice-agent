# Decisions: Aria, AI Voice Agent for Aura Skincare

**[▶ Try Aria live](https://aura-skincare-voice-agent-1-uzsb.onrender.com/)**

> A voice agent for order status, cancellation and returns in English, Hindi and Hinglish.

---

## 👥 Who uses this

| User | What they do |
|---|---|
| **Customer** | Calls Aria about order status, cancellation and returns |
| **Support manager** | Sets her tone, speed and voice, and checks call history |

---

## ⚖️ Three choices

| I chose | Instead of | Why |
|---|---|---|
| **Whisper on Groq** | Chrome speech recognition | Chrome often got words wrong: it wrote "apply" when I spoke about an order, and "rack" for "track" |
| **Sarvam voice** | Browser voice | More natural, especially in Hindi. Needs an API key and credits |
| **Rules in code** | Rules only in the prompt | The AI can ignore a prompt, but the code refuses to cancel an order that isn't in Processing |

---

## 🐞 One thing the AI got wrong

**Problem:** Aria promised a return pickup and refund that she could not arrange.

**How I caught it:** My friends tested her with cancel and return requests and did not get correct answers.

**Fix:** With Claude's help, I added a stricter prompt and a code check that blocks some false promises.

**Still open:** The check does not catch every wording.

---

## 📈 What breaks first with 50 calls

I think the **Groq or Sarvam rate limits** will fail first, so callers would get errors or delays.
