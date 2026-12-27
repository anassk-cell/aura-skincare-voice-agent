"""FastAPI backend for Aria — Aura Skincare AI Voice Agent."""

import os
from pathlib import Path
import time
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from data import ORDERS, reset_orders
from prompts import build_system_prompt
from tools import TOOL_FUNCTIONS, TOOL_MAP

# Load backend/.env regardless of the working directory uvicorn is launched from.
load_dotenv(Path(__file__).resolve().parent / ".env")

DEFAULT_GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"
MAX_TOOL_ROUNDS = 5

raw_origins = os.getenv("ALLOWED_ORIGINS", "").strip()
allowed_origins = [origin.strip() for origin in raw_origins.split(",") if origin.strip()] if raw_origins else ["*"]

app = FastAPI(
    title="Aria — Aura Skincare Voice Agent API",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    # Browsers reject Access-Control-Allow-Credentials: true with wildcard origin '*'.
    allow_credentials=bool(raw_origins),
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatMessage(BaseModel):
    role: str = Field(..., description="'user' or 'assistant'")
    content: str = Field(..., description="Message text")


class AgentConfig(BaseModel):
    tone: str = "Friendly"
    language: str = "Auto"
    reply_length: str = "Short"
    custom_instructions: str = ""


class ChatRequest(BaseModel):
    messages: list[ChatMessage]
    config: AgentConfig = Field(default_factory=AgentConfig)


class ToolUsageRecord(BaseModel):
    name: str
    args: dict[str, Any]
    result: dict[str, Any]


class ChatResponse(BaseModel):
    reply: str
    latency_ms: int
    tools_used: list[ToolUsageRecord]
    handoff: dict[str, Any] | None = None


def _get_gemini_client() -> genai.Client:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(
            status_code=500,
            detail="GEMINI_API_KEY is not set. Add it to backend/.env and restart the server.",
        )
    return genai.Client(api_key=api_key)


def _build_contents(messages: list[ChatMessage]) -> list[types.Content]:
    contents: list[types.Content] = []
    for msg in messages:
        text = (msg.content or "").strip()
        if not text:
            continue
        role_lower = (msg.role or "").strip().lower()
        if role_lower == "user":
            gemini_role = "user"
        elif role_lower in ("assistant", "model"):
            gemini_role = "model"
        else:
            # Ignore client-supplied system messages so brand policies cannot be bypassed.
            continue
        contents.append(
            types.Content(
                role=gemini_role,
                parts=[types.Part.from_text(text=text)],
            )
        )
    return contents


@app.get("/api/health")
def health_check() -> dict[str, Any]:
    """Basic health check endpoint for local dev and Render deployment."""
    return {
        "status": "ok",
        "service": "aria-aura-skincare-backend",
        "model": DEFAULT_GEMINI_MODEL,
        "gemini_configured": bool(os.getenv("GEMINI_API_KEY", "").strip()),
    }


@app.get("/api/orders")
def list_orders() -> dict[str, Any]:
    """Return current mock orders for the frontend sample-orders helper box."""
    return {
        "orders": list(ORDERS.values()),
        "count": len(ORDERS),
    }


@app.post("/api/reset")
def reset_state() -> dict[str, Any]:
    """Restore all in-memory mock orders to their initial state."""
    restored = reset_orders()
    return {
        "ok": True,
        "message": "Mock orders restored to initial state.",
        "orders": list(restored.values()),
    }


@app.post("/api/chat", response_model=ChatResponse)
def chat(request: ChatRequest) -> ChatResponse:
    """Process a multi-turn conversation with Gemini function calling and latency tracking."""
    start = time.perf_counter()

    contents = _build_contents(request.messages)
    if not contents or not any(c.role == "user" for c in contents):
        raise HTTPException(
            status_code=400,
            detail="Request must include at least one non-empty user message.",
        )

    client = _get_gemini_client()
    system_prompt = build_system_prompt(
        tone=request.config.tone,
        language=request.config.language,
        reply_length=request.config.reply_length,
        custom_instructions=request.config.custom_instructions,
    )

    gen_config = types.GenerateContentConfig(
        system_instruction=system_prompt,
        tools=TOOL_FUNCTIONS,
        automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
        temperature=0.4,
    )

    tools_used: list[ToolUsageRecord] = []
    handoff: dict[str, Any] | None = None
    reply = ""

    try:
        for _ in range(MAX_TOOL_ROUNDS):
            response = client.models.generate_content(
                model=DEFAULT_GEMINI_MODEL,
                contents=contents,
                config=gen_config,
            )

            function_calls = response.function_calls or []
            if not function_calls:
                reply = (response.text or "").strip()
                break

            if not response.candidates or response.candidates[0].content is None:
                raise HTTPException(
                    status_code=502,                
                    detail="Gemini returned an empty function call candidate.",
                )

            contents.append(response.candidates[0].content)
            tool_response_parts = []
            prev = next((m.content for m in reversed(request.messages[:-1]) if m.role == "assistant"), "")
            said = " ".join(request.messages[-1].content.lower().replace(",", " ").strip(" .!।").split())
            yes = {"yes", "yes please", "yes cancel it", "yes please cancel it", "yes cancel", "confirm",
                   "haan", "haan ji", "haan cancel kar do", "haan ji cancel kar do", "हाँ", "हां", "हाँ जी", "हां जी"}

            for fc in function_calls:
                tool_name = fc.name or ""
                tool_args = dict(fc.args) if fc.args else {}
                tool_fn = TOOL_MAP.get(tool_name)
                oid = str(tool_args.get("order_id", "")).strip().upper()

                if tool_name == "cancel_order" and (said not in yes or oid not in prev.upper()):
                    result = {"ok": False, "error": f"Ask the user to confirm cancelling {oid} with a yes."}
                elif tool_fn is None:
                    result: dict[str, Any] = {
                        "ok": False,
                        "error": f"Unknown tool requested: {tool_name}",
                    }
                else:
                    try:
                        result = tool_fn(**tool_args)
                    except TypeError as exc:
                        result = {
                            "ok": False,
                            "error": f"Invalid arguments for {tool_name}: {exc}",
                        }
                    except Exception as exc:
                        result = {
                            "ok": False,
                            "error": f"Tool {tool_name} failed: {exc}",
                        }

                tools_used.append(
                    ToolUsageRecord(
                        name=tool_name,
                        args=tool_args,
                        result=result,
                    )
                )

                if (
                    tool_name == "transfer_to_human"
                    and isinstance(result, dict)
                    and result.get("handoff")
                ):
                    handoff = result["handoff"]

                tool_response_parts.append(
                    types.Part.from_function_response(
                        name=tool_name,
                        response=result,
                    )
                )

            contents.append(types.Content(role="tool", parts=tool_response_parts))

        if not reply:
            if handoff:
                reply = (
                    "I have escalated your request to our Aura Skincare support team "
                    "with a full summary so they can assist you shortly."
                )
            else:
                reply = "I'm sorry, I couldn't complete that response right now. Could you please repeat that?"
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Gemini API error: {exc}",
        ) from exc

    latency_ms = round((time.perf_counter() - start) * 1000)

    return ChatResponse(
        reply=reply,
        latency_ms=latency_ms,
        tools_used=tools_used,
        handoff=handoff,
    )
