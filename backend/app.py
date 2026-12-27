"""FastAPI backend for Aria — Aura Skincare AI Voice Agent."""

import os
from pathlib import Path
import re
import time
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.genai import types
from pydantic import BaseModel, Field, field_validator

from data import ORDERS, reset_orders
from prompts import build_system_prompt
from tools import TOOL_FUNCTIONS, TOOL_MAP
from confirmation import PendingCancellationStore, affirmative_confirmation

load_dotenv(Path(__file__).resolve().parent / ".env")
DEFAULT_GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash").strip() or "gemini-3.8-flash"
MAX_TOOL_ROUNDS = 5
VERIFIED: dict[str, dict[str, Any]] = {}  # conversation_id -> verified order
PENDING_CANCELLATIONS = PendingCancellationStore(ttl_seconds=300)
raw_origins = os.getenv("ALLOWED_ORIGINS", "").strip()
allowed_origins = [item.strip() for item in raw_origins.split(",") if item.strip()] if raw_origins else ["*"]

app = FastAPI(title="Aria — Aura Skincare Voice Agent API", version="1.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=bool(raw_origins),
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Accept"],
)


class ChatMessage(BaseModel):
    role: str
    content: str = Field(max_length=6000)

    @field_validator("role")
    @classmethod
    def valid_role(cls, value: str) -> str:
        normalized = value.strip().lower()
        if normalized not in {"user", "assistant", "model"}:
            raise ValueError("role must be user or assistant")
        return normalized


class AgentConfig(BaseModel):
    tone: str = "Friendly"
    language: str = "Auto"
    reply_length: str = "Short"
    custom_instructions: str = Field(default="", max_length=1200)


class ChatRequest(BaseModel):
    conversation_id: str = Field(min_length=8, max_length=100)
    messages: list[ChatMessage] = Field(min_length=1, max_length=40)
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
        raise HTTPException(status_code=503, detail="Gemini API key is not configured. Add GEMINI_API_KEY to backend/.env.")
    return genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=20000))


def _build_contents(messages: list[ChatMessage]) -> list[types.Content]:
    contents: list[types.Content] = []
    for msg in messages:
        text = msg.content.strip()
        if not text:
            continue
        role = "user" if msg.role == "user" else "model"
        contents.append(types.Content(role=role, parts=[types.Part.from_text(text=text)]))
    return contents



@app.get("/api/health")
def health_check() -> dict[str, Any]:
    return {"status": "ok", "service": "aria-aura-skincare-backend", "model": DEFAULT_GEMINI_MODEL,
            "gemini_configured": bool(os.getenv("GEMINI_API_KEY", "").strip())}


@app.get("/api/orders")
def list_orders() -> dict[str, Any]:
    # Phone suffixes are shown only in this explicit demo helper, not in customer lookup responses.
    return {"orders": list(ORDERS.values()), "count": len(ORDERS)}


@app.post("/api/reset")
def reset_state() -> dict[str, Any]:
    restored = reset_orders()
    VERIFIED.clear()
    return {"ok": True, "message": "Mock orders restored to initial state.", "orders": list(restored.values())}


@app.post("/api/chat", response_model=ChatResponse)
def chat(request: ChatRequest) -> ChatResponse:
    start = time.perf_counter()
    contents = _build_contents(request.messages)
    if not contents or not any(m.role == "user" and m.content.strip() for m in request.messages):
        raise HTTPException(status_code=400, detail="Request must include at least one non-empty user message.")

    # A pending cancellation only survives if the newest message is a clear yes.
    if not affirmative_confirmation(request.messages[-1].content):
        PENDING_CANCELLATIONS.clear(request.conversation_id)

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
        temperature=0.3,
    )
    tools_used: list[ToolUsageRecord] = []
    handoff: dict[str, Any] | None = None
    reply = ""

    try:
        for _ in range(MAX_TOOL_ROUNDS):
            response = client.models.generate_content(model=DEFAULT_GEMINI_MODEL, contents=contents, config=gen_config)
            function_calls = response.function_calls or []
            if not function_calls:
                reply = (response.text or "").strip()
                break
            if not response.candidates or response.candidates[0].content is None:
                raise HTTPException(status_code=502, detail="Gemini returned an empty function-call candidate.")

            contents.append(response.candidates[0].content)
            tool_response_parts: list[types.Part] = []
            for function_call in function_calls:
                tool_name = function_call.name or ""
                tool_args = dict(function_call.args) if function_call.args else {}
                tool_fn = TOOL_MAP.get(tool_name)

                if tool_name in ("get_order_details", "cancel_order"):
                    order_id = str(tool_args.get("order_id", "")).strip().upper()
                    phone = str(tool_args.get("phone_last_4", "")).strip()
                    result = TOOL_MAP["get_order_details"](order_id, phone)
                    if result["ok"]:
                        VERIFIED[request.conversation_id] = result["order"]
                        if tool_name == "cancel_order":
                            confirmed = True
                            if result["order"]["status"] == "Processing":
                                confirmed = PENDING_CANCELLATIONS.consume_confirmation(
                                    request.conversation_id, order_id,
                                    affirmative_confirmation(request.messages[-1].content))
                            if confirmed:  # non-Processing orders are refused inside cancel_order
                                result = TOOL_MAP["cancel_order"](order_id, phone, True)
                            else:
                                result = {"ok": False, "confirmation_required": True,
                                          "error": f"Ask the user for a clear yes to cancel {order_id} ({result['order']['item']})."}
                elif tool_fn is None:
                    result = {"ok": False, "error": f"Unknown tool requested: {tool_name}"}
                else:
                    if tool_name == "transfer_to_human":
                        known = VERIFIED.get(request.conversation_id, {})
                        tool_args["customer"] = known.get("customer_name", "Unverified caller")
                        tool_args["order_id"] = known.get("order_id", "N/A")
                    try:
                        result = tool_fn(**tool_args)
                    except Exception:
                        result = {"ok": False, "error": f"Tool {tool_name} failed."}

                if "phone_last_4" in tool_args:
                    tool_args["phone_last_4"] = "****"
                tools_used.append(ToolUsageRecord(name=tool_name, args=tool_args, result=result))
                if tool_name == "transfer_to_human" and result.get("handoff"):
                    handoff = result["handoff"]
                tool_response_parts.append(types.Part(function_response=types.FunctionResponse(id=function_call.id, name=tool_name, response=result)))
            contents.append(types.Content(role="user", parts=tool_response_parts))
        if not reply:
            reply = "I’m sorry, I couldn’t complete that response. I can connect you with our support team."
    except HTTPException:
        raise
    except Exception as exc:
        print(f"Gemini error: {type(exc).__name__}: {exc}")
        done = next((t.result.get("message") for t in tools_used if t.name == "cancel_order" and t.result.get("ok")), None)
        if done:  # the action already happened, so report it instead of an error
            return ChatResponse(reply=done, latency_ms=round((time.perf_counter() - start) * 1000), tools_used=tools_used, handoff=handoff)
        # Avoid exposing provider internals or credentials in public error responses.
        raise HTTPException(status_code=502, detail="The AI provider could not complete the request. Please try again.") from exc

    latency_ms = round((time.perf_counter() - start) * 1000)
    return ChatResponse(reply=reply, latency_ms=latency_ms, tools_used=tools_used, handoff=handoff)
