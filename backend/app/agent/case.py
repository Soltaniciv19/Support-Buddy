import time
from contextlib import contextmanager
from dataclasses import dataclass
from typing import Self, TypedDict

from ..store import (
    Message,
    Refund,
    Run,
    Session,
    get_ticket,
    order_for,
    recent,
    request_refund,
)
from .policies import Policies

REFUND_TOOL = "request_refund"


class OrderSummary(TypedDict):
    number: int
    product: str
    amount: float
    status: str
    refund: str | None
    days_since_delivery: int | None


@dataclass(frozen=True)
class CaseContext:
    name: str
    topic: str
    messages: list[dict[str, str]]
    history: list[tuple[str, str]]

    @classmethod
    def load(cls, ticket_id: int) -> Self:
        with Session() as db:
            ticket = get_ticket(db, ticket_id)
            return cls(
                name=ticket.name.split()[0],
                topic=ticket.topic,
                messages=[
                    {"from": message.author, "text": message.body}
                    for message in recent(db, Message, ticket_id, 20)
                ],
                history=[
                    (run.question, run.reply)
                    for run in recent(db, Run, ticket_id, 4)
                    if not run.failed
                ],
            )


class CaseTools:
    def __init__(self, run: Run, policies: Policies, submit: bool):
        self.run = run
        self.policies = policies
        self.submit = submit

    @contextmanager
    def step(self, name: str):
        start = time.monotonic()
        step = {"name": name, "ok": False}
        self.run.steps.append(step)
        try:
            yield
            step["ok"] = True
        finally:
            step["ms"] = round((time.monotonic() - start) * 1000, 2)

    def lookup_order(self) -> OrderSummary:
        with self.step("lookup_order"), Session() as db:
            order = order_for(db, self.run.ticket)
            refund = db.get(Refund, order.id)
            return {
                "number": order.id,
                "product": order.product,
                "amount": order.cents / 100,
                "status": order.status,
                "refund": refund.status if refund else None,
                "days_since_delivery": int((time.time() - order.delivered) / 86400)
                if order.delivered
                else None,
            }

    def search_policies(self, query: str) -> list[dict[str, str]]:
        with self.step("search_policies"):
            docs = self.policies.search(query[:2000])
            for doc in docs:
                if doc not in self.run.sources:
                    self.run.sources.append(doc)
            return docs

    def submit_request(self):
        if not self.submit:
            raise PermissionError("Explicit submission required")
        with self.step(REFUND_TOOL), Session.begin() as db:
            refund = request_refund(db, self.run.ticket, self.run.question)
            return {"status": refund.status}
