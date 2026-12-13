import logging
import os
import time

from ..store import Run, Session
from .case import REFUND_TOOL, CaseContext, CaseTools
from .claude import claude_reply
from .demo import demo_reply
from .policies import Policies

logger = logging.getLogger(__name__)


class Workflow:
    def __init__(
        self, ticket_id: int, policies: Policies, question: str, submit: bool = False
    ):
        self.run = Run(
            ticket=ticket_id,
            created=time.time(),
            question=question,
            sources=[],
            steps=[],
            cost=None,
            model=os.getenv("CLAUDE_MODEL") or "sonnet",
        )
        self.context = CaseContext.load(ticket_id)
        self.tools = CaseTools(self.run, policies, submit)

    async def execute(self, *, demo: bool = False) -> Run:
        start = time.monotonic()
        strategy = (
            demo_reply if demo or not os.getenv("ANTHROPIC_API_KEY") else claude_reply
        )
        try:
            self.run.reply = await strategy(self.context, self.tools)
            if self.tools.submit and not any(
                step["name"] == REFUND_TOOL and step["ok"] for step in self.run.steps
            ):
                raise RuntimeError("Submission missing")
        except Exception as exc:  # noqa: BLE001 - persist a sanitized failure even for provider errors
            logger.error("Agent failed (%s)", type(exc).__name__)
            self.run.failed = True
            self.run.reply = "Buddy couldn’t complete this request. Check the order and agent configuration, then try again."
        self.run.duration = round((time.monotonic() - start) * 1000)
        with Session.begin() as db:
            db.add(self.run)
        return self.run
