from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import Field
from sqlalchemy.exc import IntegrityError

from . import chat_service
from .access import require_chat, require_demo
from .schemas import Text
from .seed import CASES

demo = APIRouter(prefix="/api/demo/chats", dependencies=[Depends(require_demo)])
chat = APIRouter(prefix="/api/chat/{ticket_id}", dependencies=[Depends(require_chat)])


class NewChat(Text):
    profile: int = Field(ge=1, le=len(CASES))
    topic: Literal[
        "Refund", "Shipping", "Order change", "Cancellation", "Exchange", "Billing"
    ]


@demo.get("")
def demo_choices():
    return chat_service.demo_choices()


@demo.post("", status_code=201)
def start_demo_chat(data: NewChat):
    try:
        return chat_service.start_demo_chat(data.profile, data.topic, data.body)
    except IntegrityError as exc:
        raise HTTPException(409, "Couldn’t start this chat. Please try again.") from exc


@chat.get("")
def customer_chat(ticket_id: int):
    return chat_service.customer_chat(ticket_id)


@chat.post("/messages")
def post_message(ticket_id: int, data: Text):
    chat_service.post_message(ticket_id, data.body)
