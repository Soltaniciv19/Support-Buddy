import time

from sqlalchemy import func, select

from .seed import CASES, sample_order
from .store import (
    Message,
    Order,
    Refund,
    Session,
    Ticket,
    get_ticket,
    order_for,
    receive_message,
    recent,
)

CUSTOMER_VISIBLE_AUTHORS = {"customer", "operator", "system"}


def demo_choices():
    with Session() as db:
        tickets = [
            {"id": ticket_id, "name": name, "order_id": order_id}
            for ticket_id, name, order_id in db.execute(
                select(Ticket.id, Ticket.name, Order.id).join(Order).order_by(Ticket.id)
            )
        ]
    profiles = [
        {"id": i, "name": name, "product": product, "status": status, "topic": topic}
        for i, (name, topic, _, product, _, status, _) in enumerate(CASES, 1)
    ]
    return {"tickets": tickets, "profiles": profiles}


def start_demo_chat(profile: int, topic: str, body: str):
    name = CASES[profile - 1][0]
    with Session.begin() as db:
        # Serialize demo numbering alongside the explicitly numbered seed data.
        get_ticket(db, 1, lock=True)
        ticket_id = db.scalar(select(func.max(Ticket.id))) + 1
        order_id = db.scalar(select(func.max(Order.id))) + 1
        ticket = Ticket(id=ticket_id, name=name, topic=topic)
        db.add(ticket)
        receive_message(db, ticket, body)
        db.add(sample_order(profile, ticket_id, order_id, time.time()))
    return {"id": ticket_id, "order_id": order_id, "name": name}


def customer_chat(ticket_id: int):
    with Session() as db:
        ticket = get_ticket(db, ticket_id)
        order = order_for(db, ticket_id)
        refund = db.get(Refund, order.id)
        return {
            "name": ticket.name,
            "closed": ticket.closed,
            "order": {
                "id": order.id,
                "product": order.product,
                "status": order.status,
                "address": order.address,
                "cents": order.cents,
            },
            "refund": refund.status if refund else None,
            "messages": [
                {
                    "id": message.id,
                    "author": message.author,
                    "body": message.body,
                    "photo": message.photo,
                    "created": message.created,
                }
                for message in recent(db, Message, ticket_id, 200)
                if message.author in CUSTOMER_VISIBLE_AUTHORS
            ],
        }


def post_message(ticket_id: int, body: str):
    with Session.begin() as db:
        receive_message(db, get_ticket(db, ticket_id, lock=True), body)
