"""Server-side, short-lived confirmation state for cancellation actions."""
import unicodedata
from threading import Lock
import time


def affirmative_confirmation(latest_user_text: str) -> bool:
    """Accept clear standalone affirmative phrases; ambiguous responses fail closed."""
    raw = str(latest_user_text or "").lower()
    normalized = "".join(
        ch if unicodedata.category(ch)[0] in {"L", "M", "N"} or ch.isspace() else " "
        for ch in raw
    )
    normalized = " ".join(normalized.split())
    accepted = {
        "yes", "yes cancel", "yes cancel it", "yes please", "yes cancel my order", "yes cancel the order", "yes please cancel it", "please cancel it", "confirm", "i confirm",
        "haan", "han", "haan ji", "haan cancel kar do", "ji haan", "haan kar do", "haan ji cancel kar do", "cancel kar do", "ji bilkul", "हाँ जी", "हां जी", "जी हाँ", "हाँ", "हां", "हाँ कैंसल कर दो",
    }
    return normalized in accepted


class PendingCancellationStore:
    """Keep one order awaiting confirmation per conversation, expiring automatically."""

    def __init__(self, ttl_seconds: int = 300):
        self.ttl_seconds = ttl_seconds
        self._pending: dict[str, tuple[str, float]] = {}
        self._lock = Lock()

    def consume_confirmation(self, conversation_id: str, order_id: str, affirmative: bool) -> bool:
        now = time.time()
        with self._lock:
            for key, (_, created_at) in list(self._pending.items()):
                if now - created_at > self.ttl_seconds:
                    self._pending.pop(key, None)
            pending = self._pending.get(conversation_id)
            if pending and pending[0] == order_id and affirmative:
                self._pending.pop(conversation_id, None)
                return True
            self._pending[conversation_id] = (order_id, now)
            return False

    def clear(self, conversation_id: str) -> None:
        with self._lock:
            self._pending.pop(conversation_id, None)
