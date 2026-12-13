import time

from sqlalchemy import select

from .agent.workflow import Workflow
from .store import Message, Order, Session, Ticket

# Topic, opening message, product, price in cents, fulfillment and age in minutes.
CASES = [
    (
        "Olivia Bennett",
        "Refund",
        "Hi! I received my headphones yesterday, but the left side isn’t working. Could I get a refund?",
        "Aura Wireless Headphones",
        12900,
        "Delivered",
        2,
    ),
    (
        "James Wilson",
        "Shipping",
        "Hey, do you have an update on my delivery?",
        "Canvas Weekender",
        8900,
        "Shipped",
        8,
    ),
    (
        "Sophia Chen",
        "Order change",
        "Can I change the shipping address on my order?",
        "Linen Travel Set",
        6400,
        "Processing",
        14,
    ),
    (
        "Daniel Brooks",
        "Cancellation",
        "I placed this order twice by mistake. Can you cancel it?",
        "Everyday Backpack",
        11800,
        "Processing",
        26,
    ),
    (
        "Mia Davis",
        "Exchange",
        "Is it possible to exchange this for a smaller size?",
        "Merino Crewneck",
        9600,
        "Delivered",
        42,
    ),
    (
        "Ethan Miller",
        "Billing",
        "Could you send me an invoice for my purchase?",
        "Desk Lamp",
        7500,
        "Delivered",
        65,
    ),
    (
        "Isabella Garcia",
        "Refund",
        "I’d like to return my order. What’s the next step?",
        "Stoneware Set",
        4800,
        "Delivered",
        120,
    ),
    (
        "Noah Taylor",
        "Shipping",
        "My tracking link hasn’t updated since Monday.",
        "Studio Tote",
        5400,
        "Shipped",
        185,
    ),
    (
        "Ava Morgan",
        "Exchange",
        "Thanks, the new color is perfect!",
        "Wool Scarf",
        4500,
        "Delivered",
        300,
    ),
]


def sample_order(profile: int, ticket_id: int, order_id: int, now: float):
    _, _, _, product, cents, status, _ = CASES[profile - 1]
    return Order(
        id=order_id,
        ticket=ticket_id,
        product=product,
        cents=cents,
        status=status,
        address=f"{100 + profile} Garden Street, Portland, OR 97205",
        delivered=now - 86400 * profile if status == "Delivered" else None,
    )


async def seed(policies):
    now = time.time()
    with Session.begin() as db:
        if db.scalar(select(Ticket.id).limit(1)):
            return
        for i, (name, topic, body, _, _, _, minutes) in enumerate(CASES, 1):
            messages = [("customer", body, minutes)]
            if i == 1:
                messages = [
                    ("customer", body, 12),
                    (
                        "operator",
                        "Hi Olivia! I’m sorry about that. Could you share your order number and a photo of the headphones?",
                        9,
                    ),
                    (
                        "customer",
                        "Of course! My order number is #10482. Here’s a photo.",
                        6,
                    ),
                    (
                        "operator",
                        "Thanks! Would you prefer a replacement or a full refund?",
                        4,
                    ),
                    ("customer", "A full refund would be great, thank you!", 2),
                ]
            db.add(
                Ticket(
                    id=i,
                    name=name,
                    topic=topic,
                    updated=now - minutes * 60,
                    preview=messages[-1][1],
                    unread=i in (2, 3, 5),
                    closed=i == 9,
                )
            )
            db.flush()
            db.add(sample_order(i, i, 10483 - i, now))
            for author, text, age in messages:
                db.add(
                    Message(
                        ticket=i,
                        author=author,
                        body=text,
                        created=now - 60 * age,
                        photo=i == 1 and age == 6,
                    )
                )
    for i in (4, 3, 2, 1):
        if i == 1:
            await Workflow(
                i,
                policies,
                "Request a full refund. The left side of the headphones is defective.",
                True,
            ).execute(demo=True)
        await Workflow(i, policies, "Draft a reply to the customer").execute(demo=True)
