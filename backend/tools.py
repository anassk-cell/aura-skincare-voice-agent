"""Validated tool functions exposed to Gemini function calling for Aria."""

from copy import deepcopy
from datetime import datetime, timezone
import hmac
from typing import Any
import uuid

from data import ORDERS

_VERIFICATION_ERROR = {
    "ok": False,
    "error": (
        "Order verification failed. Please double-check both the Order ID "
        "and the last 4 digits of the registered phone number."
    ),
}


def _normalize_order_id(order_id: str) -> str:
    return str(order_id or "").strip().upper()


def _normalize_phone_last_4(phone_last_4: str) -> str:
    return str(phone_last_4 or "").strip()


def _verify_order(order_id: str, phone_last_4: str) -> tuple[str, dict[str, Any] | None]:
    normalized_id = _normalize_order_id(order_id)
    normalized_phone = _normalize_phone_last_4(phone_last_4)

    if not normalized_id or len(normalized_phone) != 4 or not normalized_phone.isdigit():
        return normalized_id, None

    order = ORDERS.get(normalized_id)
    if not order:
        return normalized_id, None

    if not hmac.compare_digest(str(order["phone_last_4"]), normalized_phone):
        return normalized_id, None

    return normalized_id, order


def get_order_details(order_id: str, phone_last_4: str) -> dict[str, Any]:
    """Fetch order details ONLY after verifying both order ID and last 4 phone digits.

    Args:
        order_id: Customer order identifier (for example, 'ORD-101').
        phone_last_4: Last 4 digits of the phone number linked to the order.

    Returns:
        A dict containing order details when verified, or a generic error without leaking data.
    """
    _, order = _verify_order(order_id, phone_last_4)
    if not order:
        return dict(_VERIFICATION_ERROR)

    safe_order = deepcopy(order)
    safe_order.pop("phone_last_4", None)
    return {
        "ok": True,
        "order": safe_order,
    }


def cancel_order(order_id: str, phone_last_4: str, confirmed: bool) -> dict[str, Any]:
    """Cancel an order ONLY if verified AND currently in 'Processing' status.

    Args:
        order_id: Customer order identifier (for example, 'ORD-103').
        phone_last_4: Last 4 digits of the phone number linked to the order.
        confirmed: Must be true only after the customer explicitly confirms the exact order.

    Returns:
        A dict indicating cancellation success or a clear validation error.
    """
    if confirmed is not True:
        return {"ok": False, "error": "Explicit customer confirmation is required before cancellation."}

    normalized_id, order = _verify_order(order_id, phone_last_4)
    if not order:
        return dict(_VERIFICATION_ERROR)

    current_status = order["status"]
    if current_status == "Cancelled":
        return {
            "ok": False,
            "error": f"Order {normalized_id} is already cancelled.",
            "status": current_status,
        }

    if current_status != "Processing":
        return {
            "ok": False,
            "error": (
                f"Order {normalized_id} cannot be cancelled because its current status "
                f"is '{current_status}'. Only orders in 'Processing' status can be cancelled."
            ),
            "status": current_status,
        }

    order["status"] = "Cancelled"
    payment_note = (
        "Since this was a Cash on Delivery order, no refund is needed."
        if order["payment_method"] == "COD"
        else "Our team can help with any refund questions."
    )

    return {
        "ok": True,
        "message": f"Order {normalized_id} has been cancelled. {payment_note}",
        "order": deepcopy(order),
    }


def transfer_to_human(customer: str, order_id: str, reason: str, summary: str) -> dict[str, Any]:
    """Escalate the conversation to a human support specialist with a structured handoff payload.

    Args:
        customer: Customer's name (or 'Unknown Customer' if not verified yet).
        order_id: Related order ID if available (or 'N/A').
        reason: Short category or reason for escalation (for example, 'Damaged item replacement').
        summary: Brief context summary so the human agent can resolve the issue quickly.

    Returns:
        A dict containing a structured handoff object for the frontend card.
    """
    normalized_order_id = _normalize_order_id(order_id) or "N/A"
    cleaned_reason = str(reason or "Customer requested human support").strip()
    is_high_priority = any(
        keyword in cleaned_reason.lower()
        for keyword in ("damaged", "broken", "leak", "glass", "defective", "urgent")
    )

    handoff_payload = {
        "ticket_id": f"ESC-{uuid.uuid4().hex[:6].upper()}",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "customer": str(customer or "Unknown Customer").strip(),
        "order_id": normalized_order_id,
        "reason": cleaned_reason,
        "summary": str(summary or "").strip(),
        "queue": "Aura Skincare Support Team",
        "priority": "high" if is_high_priority else "normal",
        "status": "transferred",
    }

    return {
        "ok": True,
        "handoff": handoff_payload,
        "message": "Your request has been handed off to a human support specialist.",
    }


TOOL_FUNCTIONS = [get_order_details, cancel_order, transfer_to_human]

TOOL_MAP = {
    "get_order_details": get_order_details,
    "cancel_order": cancel_order,
    "transfer_to_human": transfer_to_human,
}
