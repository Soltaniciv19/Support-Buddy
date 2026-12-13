import hashlib
import os
import secrets
import time
from typing import Annotated

from fastapi import Header, HTTPException
from sqlalchemy import delete

from .store import ChatAccess, Session, get_ticket


def open_demo():
    return os.getenv("DEMO_MODE", "true") == "true" and not any(
        os.getenv(key) for key in ("OPERATOR_KEY", "REVIEWER_KEY", "ANTHROPIC_API_KEY")
    )


def role(authorization: Annotated[str | None, Header()] = None):
    if open_demo():
        return "Demo reviewer"
    for name in ("Operator", "Reviewer"):
        key = os.getenv(f"{name.upper()}_KEY")
        if key and secrets.compare_digest(authorization or "", f"Bearer {key}"):
            return name
    raise HTTPException(401, "Enter a valid workspace key.")


def require_demo():
    if not open_demo():
        raise HTTPException(403, "Open a customer chat link from the support inbox.")


def digest(token: str):
    return hashlib.sha256(token.encode()).hexdigest()


def issue_chat_access(ticket_id: int):
    token = secrets.token_urlsafe(32)
    now = time.time()
    with Session.begin() as db:
        get_ticket(db, ticket_id)
        db.execute(delete(ChatAccess).where(ChatAccess.expires <= now))
        db.add(ChatAccess(digest=digest(token), ticket=ticket_id, expires=now + 3600))
    return token


def require_chat(ticket_id: int, x_chat_token: Annotated[str | None, Header()] = None):
    if open_demo():
        return
    with Session() as db:
        grant = db.get(ChatAccess, digest(x_chat_token or ""))
        if not grant or grant.ticket != ticket_id or grant.expires <= time.time():
            raise HTTPException(403, "This chat link is invalid or has expired.")
