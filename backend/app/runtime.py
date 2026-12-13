import os
import time
from contextlib import asynccontextmanager
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from pydantic import Field
from sqlalchemy import func, select

from .access import issue_chat_access, role
from .agent.policies import POLICIES, Policies
from .agent.workflow import Workflow
from .chat import chat, demo
from .schemas import Input, Text
from .seed import seed
from .store import (
    Base,
    Message,
    Order,
    Refund,
    Run,
    Session,
    Ticket,
    change_order,
    decide_refund,
    engine,
    get_ticket,
    order_for,
    receive_message,
    recent,
)


@asynccontextmanager
async def lifespan(app):
    Base.metadata.create_all(engine)
    app.state.policies = Policies()
    await seed(app.state.policies)
    yield
    app.state.policies.client.close()
    engine.dispose()


app = FastAPI(title="Support Buddy", lifespan=lifespan)
api = APIRouter(prefix="/api", dependencies=[Depends(role)])


@app.middleware("http")
async def prevent_api_caching(request: Request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


class Ask(Text):
    submit: bool = False


class Address(Input):
    address: str = Field(min_length=6, max_length=240)


class Flag(Input):
    field: Literal["starred", "closed", "unread"]
    value: bool


class Decision(Input):
    status: Literal["Approved", "Declined"]


@api.get("/workspace")
def workspace(user: Annotated[str, Depends(role)]):
    with Session() as db:
        tickets = [
            jsonable_encoder(ticket) | {"order_id": order_id}
            for ticket, order_id in db.execute(
                select(Ticket, Order.id).join(Order).order_by(Ticket.updated.desc())
            )
        ]
        refunds = [
            {"refund": r, "order": o}
            for r, o in db.execute(
                select(Refund, Order).join(Order).order_by(Refund.created.desc())
            )
        ]
        return {
            "tickets": tickets,
            "refunds": refunds,
            "role": user,
            "policies": POLICIES,
            "live": bool(os.getenv("ANTHROPIC_API_KEY")),
        }


@api.get("/tickets/{ticket_id}")
def detail(ticket_id: int):
    with Session() as db:
        order = order_for(db, ticket_id)
        return {
            "order": order,
            "refund": db.get(Refund, order.id),
            "messages": recent(db, Message, ticket_id, 200),
            "runs": recent(db, Run, ticket_id, 20),
        }


@api.patch("/tickets/{ticket_id}")
def set_flag(ticket_id: int, data: Flag):
    with Session.begin() as db:
        setattr(get_ticket(db, ticket_id, lock=True), data.field, data.value)


@api.post("/tickets/{ticket_id}/messages")
def send(ticket_id: int, data: Text):
    with Session.begin() as db:
        ticket = get_ticket(db, ticket_id, lock=True)
        if ticket.closed:
            raise HTTPException(409, "Reopen the conversation before replying.")
        db.add(Message(ticket=ticket_id, author="operator", body=data.body))
        ticket.preview = data.body
        ticket.updated = time.time()


@api.post("/tickets/{ticket_id}/incoming")
def incoming(ticket_id: int, data: Text):
    with Session.begin() as db:
        receive_message(db, get_ticket(db, ticket_id, lock=True), data.body)


@api.post("/tickets/{ticket_id}/chat-access")
def chat_access(ticket_id: int):
    return {"token": issue_chat_access(ticket_id)}


@api.patch("/tickets/{ticket_id}/order")
def edit(ticket_id: int, data: Address):
    with Session.begin() as db:
        change_order(db, ticket_id, data.address)


@api.post("/tickets/{ticket_id}/cancel")
def cancel(ticket_id: int):
    with Session.begin() as db:
        change_order(db, ticket_id, None)


@api.post("/tickets/{ticket_id}/ask")
async def ask(ticket_id: int, data: Ask):
    if data.submit:
        with Session() as db:
            order = order_for(db, ticket_id)
            if order.status != "Delivered" or db.get(Refund, order.id):
                raise HTTPException(
                    409, "This order is unavailable for a new refund request."
                )
    workflow = Workflow(ticket_id, app.state.policies, data.body, data.submit)
    return await workflow.execute()


@api.post("/refunds/{order_id}")
def review(order_id: int, data: Decision, user: Annotated[str, Depends(role)]):
    if user == "Operator":
        raise HTTPException(403, "A reviewer must decide this request.")
    with Session.begin() as db:
        decide_refund(db, order_id, data.status, user)


@api.get("/runs")
def history():
    with Session() as db:
        runs = db.scalars(select(Run).order_by(Run.id.desc()).limit(100)).all()
        total, tokens, cost = db.execute(
            select(func.count(Run.id), func.sum(Run.tokens), func.sum(Run.cost))
        ).one()
        return {"runs": runs, "total": total, "tokens": tokens or 0, "cost": cost or 0}


app.include_router(api)
app.include_router(chat)
app.include_router(demo)
