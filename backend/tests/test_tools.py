import unittest

from data import ORDERS, reset_orders
from tools import cancel_order, get_order_details, transfer_to_human
from confirmation import PendingCancellationStore, affirmative_confirmation


class OrderToolTests(unittest.TestCase):
    def setUp(self):
        reset_orders()

    def test_order_lookup_requires_matching_order_and_phone(self):
        self.assertTrue(get_order_details("ORD-103", "1177")["ok"])
        self.assertFalse(get_order_details("ORD-103", "0000")["ok"])
        self.assertFalse(get_order_details("ORD-999", "1177")["ok"])

    def test_cancellation_requires_explicit_confirmation(self):
        result = cancel_order("ORD-103", "1177", confirmed=False)
        self.assertFalse(result["ok"])
        self.assertEqual(ORDERS["ORD-103"]["status"], "Processing")

    def test_processing_order_can_be_cancelled_after_confirmation(self):
        result = cancel_order("ORD-103", "1177", confirmed=True)
        self.assertTrue(result["ok"])
        self.assertEqual(ORDERS["ORD-103"]["status"], "Cancelled")

    def test_non_processing_order_cannot_be_cancelled(self):
        result = cancel_order("ORD-101", "4321", confirmed=True)
        self.assertFalse(result["ok"])
        self.assertEqual(ORDERS["ORD-101"]["status"], "Out for Delivery")

    def test_wrong_phone_cannot_cancel(self):
        result = cancel_order("ORD-103", "0000", confirmed=True)
        self.assertFalse(result["ok"])
        self.assertEqual(ORDERS["ORD-103"]["status"], "Processing")

    def test_reset_restores_cancelled_order(self):
        cancel_order("ORD-103", "1177", confirmed=True)
        reset_orders()
        self.assertEqual(ORDERS["ORD-103"]["status"], "Processing")

    def test_lookup_does_not_return_phone_suffix(self):
        result = get_order_details("ORD-103", "1177")
        self.assertNotIn("phone_last_4", result["order"])

    def test_confirmation_requires_clear_yes(self):
        self.assertTrue(affirmative_confirmation("Yes, please!"))
        self.assertTrue(affirmative_confirmation("हाँ"))
        self.assertFalse(affirmative_confirmation("yes, but wait"))
        self.assertFalse(affirmative_confirmation("maybe"))

    def test_server_confirmation_is_session_and_order_bound(self):
        store = PendingCancellationStore(ttl_seconds=300)
        self.assertFalse(store.consume_confirmation("session-123", "ORD-103", False))
        self.assertFalse(store.consume_confirmation("session-other", "ORD-103", True))
        self.assertFalse(store.consume_confirmation("session-123", "ORD-101", True))
        self.assertTrue(store.consume_confirmation("session-123", "ORD-101", True))
        self.assertFalse(store.consume_confirmation("session-123", "ORD-101", True))

    def test_handoff_payload_is_structured(self):
        result = transfer_to_human("Ananya", "ORD-103", "Damaged product", "Customer reports damage")
        self.assertTrue(result["ok"])
        self.assertEqual(result["handoff"]["order_id"], "ORD-103")
        self.assertEqual(result["handoff"]["priority"], "high")
        self.assertIn("ticket_id", result["handoff"])


if __name__ == "__main__":
    unittest.main()
