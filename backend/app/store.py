import os
import time
from typing import Any

from fastapi import HTTPException
from sqlalchemy import JSON, ForeignKey, create_engine, select, update
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

engine = create_engine(
    os.getenv("DATABASE_URL", "sqlite:///buddy.db"),
    pool_pre_ping=True,
    hide_parameters=True,
)
Session = sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


class Ticket(Base):
    __tablename__ = "tickets"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str]
    topic: Mapped[str]
    preview: Mapped[str]
    updated: Mapped[float]
    closed: Mapped[bool] = mapped_column(default=False)
    starred: Mapped[bool] = mapped_column(default=False)
    unread: Mapped[bool] = mapped_column(default=False)


class Message(Base):
    __tablename__ = "messages"
    id: Mapped[int] = mapped_column(primary_key=True)
    ticket: Mapped[int] = mapped_column(ForeignKey("tickets.id"), index=True)
    author: Mapped[str]
    body: Mapped[str]
    photo: Mapped[bool] = mapped_column(default=False)
    created: Mapped[float] = mapped_column(default=time.time)


class ChatAccess(Base):
    __tablename__ = "chat_access"
    digest: Mapped[str] = mapped_column(primary_key=True)
    ticket: Mapped[int] = mapped_column(ForeignKey("tickets.id"))
    expires: Mapped[float]


class Order(Base):
    __tablename__ = "orders"
    id: Mapped[int] = mapped_column(primary_key=True)
    ticket: Mapped[int] = mapped_column(ForeignKey("tickets.id"), unique=True)
    product: Mapped[str]
    cents: Mapped[int]
    status: Mapped[str]
    address: Mapped[str]
    delivered: Mapped[float | None]


class Refund(Base):
    __tablename__ = "refunds"
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), primary_key=True)
    reason: Mapped[str]
    status: Mapped[str] = mapped_column(default="Pending")
    created: Mapped[float] = mapped_column(default=time.time)
    decided: Mapped[float | None]
    reviewer: Mapped[str | None]


class Run(Base):
    __tablename__ = "runs"
    id: Mapped[int] = mapped_column(primary_key=True)
    ticket: Mapped[int] = mapped_column(ForeignKey("tickets.id"), index=True)
    created: Mapped[float] = mapped_column(default=time.time)
    question: Mapped[str]
    reply: Mapped[str]
    model: Mapped[str]
    steps: Mapped[list[dict[str, Any]]] = mapped_column(JSON)
    sources: Mapped[list[dict[str, str]]] = mapped_column(JSON)
    tokens: Mapped[int] = mapped_column(default=0)
    cost: Mapped[float | None]
    duration: Mapped[int]
    failed: Mapped[bool] = mapped_column(default=False)


def get_ticket(db, ticket_id: int, *, lock=False) -> Ticket:
    ticket = db.get(Ticket, ticket_id, with_for_update=lock)
    if not ticket:
        raise HTTPException(404, "Conversation not found")
    return ticket


def order_for(db, ticket_id: int, *, lock=False) -> Order:
    query = select(Order).where(Order.ticket == ticket_id)
    order = db.scalar(query.with_for_update() if lock else query)
    if not order:
        raise HTTPException(404, "Order not found")
    return order


def receive_message(db, ticket: Ticket, body: str):
    ticket.preview = body
    ticket.updated = time.time()
    ticket.closed = False
    ticket.unread = True
    db.flush()
    db.add(Message(ticket=ticket.id, author="customer", body=body))


def change_order(db, ticket_id: int, address: str | None):
    changes = {"address": address} if address else {"status": "Cancelled"}
    result = db.execute(
        update(Order)
        .where(Order.ticket == ticket_id, Order.status == "Processing")
        .values(**changes)
    )
    if not result.rowcount:
        raise HTTPException(409, "Only processing orders can be changed.")
    event = "Shipping address updated" if address else "Order cancelled"
    db.add(Message(ticket=ticket_id, author="system", body=event))


def request_refund(db, ticket_id: int, reason: str):
    order = order_for(db, ticket_id, lock=True)
    existing = db.get(Refund, order.id)
    if existing:
        return existing
    if order.status != "Delivered":
        raise HTTPException(409, "Only delivered orders can be refunded.")
    refund = Refund(order_id=order.id, reason=reason)
    db.add(refund)
    db.flush()
    return refund


def decide_refund(db, order_id: int, decision: str, reviewer: str):
    result = db.execute(
        update(Refund)
        .where(Refund.order_id == order_id, Refund.status == "Pending")
        .values(status=decision, decided=time.time(), reviewer=reviewer)
    )
    if not result.rowcount:
        raise HTTPException(409, "This request is no longer pending.")
    if decision == "Approved":
        changed = db.execute(
            update(Order)
            .where(Order.id == order_id, Order.status == "Delivered")
            .values(status="Refunded")
        )
        if not changed.rowcount:
            raise HTTPException(409, "The order is no longer eligible.")


def recent(db, model, ticket_id: int, limit: int):
    rows = db.scalars(
        select(model)
        .where(model.ticket == ticket_id)
        .order_by(model.id.desc())
        .limit(limit)
    ).all()
    return list(reversed(rows))
