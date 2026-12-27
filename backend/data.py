"""In-memory mock order database for Aura Skincare."""

from copy import deepcopy
from typing import Any

INITIAL_ORDERS: dict[str, dict[str, Any]] = {
    "ORD-101": {
        "order_id": "ORD-101",
        "customer_name": "Priya Sharma",
        "phone_last_4": "4321",
        "item": "Vitamin C Serum (30ml)",
        "amount": 699,
        "amount_display": "₹699",
        "payment_method": "Prepaid",
        "status": "Out for Delivery",
    },
    "ORD-102": {
        "order_id": "ORD-102",
        "customer_name": "Rahul Verma",
        "phone_last_4": "8890",
        "item": "Hydrating Sunscreen SPF 50",
        "amount": 499,
        "amount_display": "₹499",
        "payment_method": "Prepaid",
        "status": "Delivered (14 days ago)",
    },
    "ORD-103": {
        "order_id": "ORD-103",
        "customer_name": "Ananya Patel",
        "phone_last_4": "1177",
        "item": "Green Tea Face Wash + Toner",
        "amount": 850,
        "amount_display": "₹850",
        "payment_method": "COD",
        "status": "Processing",
    },
    "ORD-104": {
        "order_id": "ORD-104",
        "customer_name": "Karan Mehta",
        "phone_last_4": "5602",
        "item": "Night Repair Cream",
        "amount": 1250,
        "amount_display": "₹1,250",
        "payment_method": "Prepaid",
        "status": "Delivered (3 days ago)",
    },
    "ORD-105": {
        "order_id": "ORD-105",
        "customer_name": "Sneha Iyer",
        "phone_last_4": "7345",
        "item": "Skincare Gift Box",
        "amount": 2799,
        "amount_display": "₹2,799",
        "payment_method": "Prepaid",
        "status": "Shipped",
    },
    "ORD-106": {
        "order_id": "ORD-106",
        "customer_name": "Imran Khan",
        "phone_last_4": "2468",
        "item": "Rose Toner (glass bottle)",
        "amount": 450,
        "amount_display": "₹450",
        "payment_method": "COD",
        "status": "Delivered (yesterday)",
    },
}
for _id, _note in {
    "ORD-101": "BlueDart BD-982103. Expected by 6 PM today.",
    "ORD-102": "Delhivery DL-441029. Delivered 14 days ago.",
    "ORD-103": "Ordered 3 hours ago.",
    "ORD-104": "BlueDart BD-982377. Delivered 3 days ago.",
    "ORD-105": "Delhivery DL-441506. Expected in 2 days.",
    "ORD-106": "BlueDart BD-982410. Delivered yesterday.",
}.items():
    INITIAL_ORDERS[_id]["notes"] = _note
ORDERS: dict[str, dict[str, Any]] = deepcopy(INITIAL_ORDERS)


def reset_orders() -> dict[str, dict[str, Any]]:
    """Restore all mock orders in memory to their original state."""
    ORDERS.clear()
    ORDERS.update(deepcopy(INITIAL_ORDERS))
    return deepcopy(ORDERS)
