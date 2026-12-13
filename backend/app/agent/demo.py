import asyncio

from .case import CaseContext, CaseTools, OrderSummary


def draft_reply(name: str, order: OrderSummary, docs: list[dict[str, str]]) -> str:
    greeting = f"Hi {name}, "
    amount = order["amount"]
    if order["refund"] == "Approved":
        return (
            greeting
            + f"your refund of ${amount:.2f} has been approved. It should reach your original payment method in 5–7 business days."
        )
    if order["refund"] == "Declined":
        return (
            greeting
            + "we reviewed your refund request and couldn’t approve it. I can help you explore other options."
        )
    if order["status"] == "Cancelled":
        return greeting + f"your order #{order['number']} has been cancelled."
    if order["refund"] == "Pending":
        return (
            greeting
            + f"thanks for confirming. I’ve submitted your refund request for ${amount:.2f} for review. Once approved, the funds should reach your original payment method in 5–7 business days."
        )
    return greeting + (docs[0]["body"] if docs else "let me check on this for you.")


def answer_question(
    question: str, order: OrderSummary, docs: list[dict[str, str]]
) -> str:
    if "order" in question and any(
        word in question for word in ("status", "number", "lookup", "look up")
    ):
        return f"Order #{order['number']} · {order['product']} · {order['status']} · ${order['amount']:.2f}"
    if not docs:
        return "I couldn’t find a matching policy. Try asking about refunds, exchanges, shipping or billing."
    return docs[0]["body"]


def run_demo(case: CaseContext, case_tools: CaseTools) -> str:
    case_tools.run.model = "Local demo"
    case_tools.run.cost = 0
    order = case_tools.lookup_order()
    question = case_tools.run.question.lower()
    draft = "draft" in question or "reply" in question
    query = question
    if draft or case_tools.submit:
        query = "Refund defective item" if case.topic == "Refund" else case.topic
    docs = case_tools.search_policies(query)
    if case_tools.submit:
        case_tools.submit_request()
        return "The refund request is ready for human review."
    with case_tools.step("compose_reply"):
        if draft:
            return draft_reply(case.name, order, docs)
        return answer_question(question, order, docs)


async def demo_reply(case: CaseContext, case_tools: CaseTools) -> str:
    return await asyncio.to_thread(run_demo, case, case_tools)
