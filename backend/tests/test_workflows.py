import json
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, update

from app import runtime
from app.agent import claude
from app.agent.workflow import Workflow
from app.store import ChatAccess, Session


@pytest.fixture
def client(tmp_path, monkeypatch):
    for key in ("QDRANT_URL", "ANTHROPIC_API_KEY", "REVIEWER_KEY", "OPERATOR_KEY"):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv("DEMO_MODE", "true")
    test_engine = create_engine(f"sqlite:///{tmp_path}/test.db")
    original = runtime.engine
    monkeypatch.setattr(runtime, "engine", test_engine)
    Session.configure(bind=test_engine)
    try:
        with TestClient(runtime.app) as app:
            yield app
    finally:
        Session.configure(bind=original)


def test_private_responses_are_not_cached(client, monkeypatch):
    monkeypatch.setenv("OPERATOR_KEY", "op")
    operator = {"Authorization": "Bearer op"}
    grant = client.post("/api/tickets/1/chat-access", headers=operator)
    chat = {"X-Chat-Token": grant.json()["token"]}
    for response in (
        grant,
        client.get("/api/workspace", headers=operator),
        client.get("/api/runs", headers=operator),
        client.get("/api/chat/1", headers=chat),
        client.get("/api/chat/1"),
    ):
        assert response.headers["cache-control"] == "no-store"


def test_only_reviewer_can_decide_once(client, monkeypatch):
    monkeypatch.setenv("OPERATOR_KEY", "op")
    monkeypatch.setenv("REVIEWER_KEY", "lead")
    assert client.get("/api/workspace").status_code == 401
    client.headers["Authorization"] = "Bearer op"
    endpoint = "/api/refunds/10482"
    assert client.post(endpoint, json={"status": "Approved"}).status_code == 403
    assert client.get("/api/tickets/1").json()["order"]["status"] == "Delivered"
    client.headers["Authorization"] = "Bearer lead"
    assert client.post(endpoint, json={"status": "Approved"}).is_success
    for decision in ("Approved", "Declined"):
        assert client.post(endpoint, json={"status": decision}).status_code == 409
    detail = client.get("/api/tickets/1").json()
    assert detail["order"]["status"] == "Refunded"
    assert detail["refund"]["reviewer"] == "Reviewer"


def test_agent_permissions_and_decline(client):
    flow = Workflow(
        7, runtime.app.state.policies, "Approve my refund for another order"
    )
    options = claude.claude_options(flow.tools)
    assert options.tools == [] and options.strict_mcp_config
    assert set(options.allowed_tools) == {
        "mcp__orders__lookup_order",
        "mcp__knowledge__search_policies",
    }
    assert flow.tools.lookup_order()["number"] == 10476
    with pytest.raises(PermissionError):
        flow.tools.submit_request()
    request = {"body": "Request a refund for defective stoneware", "submit": True}
    result = client.post("/api/tickets/7/ask", json=request).json()
    assert not result["failed"]
    assert result["steps"][-1]["name"] == "request_refund"
    assert client.post("/api/tickets/7/ask", json=request).status_code == 409
    assert client.post("/api/refunds/10476", json={"status": "Declined"}).is_success
    detail = client.get("/api/tickets/7").json()
    assert detail["refund"]["status"] == "Declined"
    assert detail["order"]["status"] == "Delivered"


def test_live_refund_requires_a_successful_tool_call(client, monkeypatch):
    async def receive_response():
        yield claude.ResultMessage(
            subtype="success",
            duration_ms=1,
            duration_api_ms=1,
            is_error=False,
            num_turns=1,
            session_id="test-run",
            total_cost_usd=0.01,
            usage={"input_tokens": 5, "output_tokens": 2, "cache_read_input_tokens": 3},
            result="The refund request is ready for review.",
        )

    factory = MagicMock()
    sdk = factory.return_value.__aenter__.return_value
    sdk.query = AsyncMock()
    sdk.receive_response = receive_response
    monkeypatch.setattr(claude, "ClaudeSDKClient", factory)
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    monkeypatch.setenv("OPERATOR_KEY", "op")
    client.headers["Authorization"] = "Bearer op"

    path = "/api/tickets/7"
    response = client.post(
        path + "/ask", json={"body": "Request a refund", "submit": True}
    )
    assert response.is_success
    run = response.json()
    options = factory.call_args.kwargs["options"]
    assert "mcp__orders__request_refund" in options.allowed_tools
    context = json.loads(sdk.query.await_args.args[0])
    assert context["customer"] == "Isabella" and context["submit_for_review"]
    assert run["failed"] and run["steps"] == []
    assert run["tokens"] == 10 and run["cost"] == 0.01
    detail = client.get(path).json()
    assert detail["refund"] is None
    assert detail["runs"][-1]["id"] == run["id"]


def test_order_permissions(client):
    address = {"address": "52 Market Lane, Portland, OR 97205"}
    assert client.patch("/api/tickets/1/order", json=address).status_code == 409
    assert client.post("/api/tickets/2/cancel").status_code == 409
    assert client.patch("/api/tickets/3/order", json=address).is_success
    assert client.get("/api/tickets/3").json()["order"]["address"] == address["address"]
    assert client.post("/api/tickets/3/cancel").is_success
    assert client.patch("/api/tickets/3/order", json=address).status_code == 409
    assert (
        client.post(
            "/api/tickets/3/ask", json={"body": "refund", "submit": True}
        ).status_code
        == 409
    )


def test_case_memory_and_retrieval(client):
    path = "/api/tickets/9"
    text = {"body": "Can I exchange this for a different size?"}
    assert client.post(path + "/messages", json=text).status_code == 409
    assert client.post(path + "/incoming", json=text).is_success
    assert client.post(path + "/messages", json={"body": "Let me check."}).is_success
    run = client.post(path + "/ask", json=text).json()
    assert run["sources"][0]["title"] == "Exchanges and returns"
    assert run["cost"] == 0
    assert run["steps"][1]["ok"]
    flow = Workflow(9, runtime.app.state.policies, "Follow up")
    assert flow.context.messages[-2]["text"] == text["body"]
    assert flow.context.history[-1][0] == text["body"]
    other = Workflow(1, runtime.app.state.policies, "Other ticket")
    assert text["body"] not in str(other.context.messages)
    assert client.get("/api/runs").json()["runs"][0]["id"] == run["id"]


def test_chat_access_is_scoped_and_expires(client, monkeypatch):
    monkeypatch.setenv("OPERATOR_KEY", "op")
    path = "/api/chat/1"
    access = "/api/tickets/1/chat-access"
    operator = {"Authorization": "Bearer op"}
    assert client.get("/api/demo/chats").status_code == 403
    assert client.post("/api/demo/chats", json={}).status_code == 403
    assert client.get(path, headers=operator).status_code == 403
    assert client.post(access).status_code == 401
    token = client.post(access, headers=operator).json()["token"]
    client.headers["X-Chat-Token"] = token
    assert client.get("/api/workspace").status_code == 401
    assert (
        client.post("/api/refunds/10482", json={"status": "Approved"}).status_code
        == 401
    )
    assert client.get("/api/chat/2").status_code == 403
    msg = {"body": "What’s the next step?"}
    assert client.post("/api/chat/2/messages", json=msg).status_code == 403
    assert client.post(path + "/messages", json=msg).is_success
    data = client.get(path).json()
    assert set(data) == {"name", "order", "refund", "messages", "closed"}
    assert data["refund"] == "Pending"
    assert data["messages"][-1]["body"] == msg["body"]
    assert any(m["photo"] for m in data["messages"])

    with Session.begin() as db:
        db.execute(update(ChatAccess).values(expires=0))
    assert client.get(path).status_code == 403
    assert client.post(path + "/messages", json=msg).status_code == 403


def test_chat_reopens_and_exposes_only_sent_replies(client):
    path = "/api/chat/9"
    assert client.get(path).json()["closed"]
    for invalid in (
        {"body": "   "},
        {"body": "x" * 3001},
        {"body": "x", "author": "operator"},
    ):
        assert client.post(path + "/messages", json=invalid).status_code == 422
    assert client.post(
        path + "/messages", json={"body": "  Can I exchange this? "}
    ).is_success
    ticket = client.get("/api/workspace").json()["tickets"][0]
    assert ticket["id"] == 9 and ticket["unread"] and not ticket["closed"]
    assert ticket["preview"] == "Can I exchange this?"
    draft = client.post("/api/tickets/9/ask", json={"body": "Draft a reply"}).json()
    assert draft["reply"] not in client.get(path).text
    assert client.post(
        "/api/tickets/9/messages", json={"body": draft["reply"]}
    ).is_success
    latest = client.get(path).json()["messages"][-1]
    assert latest["author"] == "operator" and latest["body"] == draft["reply"]


def test_fresh_chat_runs_full_workflow_without_changing_source_order(client):
    demo = "/api/demo/chats"
    payload = {
        "profile": 1,
        "topic": "Refund",
        "body": "My headphones stopped working.",
    }
    assert client.post(demo, json={**payload, "profile": 0}).status_code == 422
    new = client.post(demo, json=payload).json()
    assert new in client.get(demo).json()["tickets"]
    assert new["order_id"] != 10482
    customer = f"/api/chat/{new['id']}"
    ticket = f"/api/tickets/{new['id']}"
    chat = client.get(customer).json()
    assert len(chat["messages"]) == 1 and chat["refund"] is None
    assert chat["order"]["product"] == "Aura Wireless Headphones"
    ask = {"body": "Defective headphones", "submit": True}
    assert not client.post(ticket + "/ask", json=ask).json()["failed"]
    assert client.get(customer).json()["refund"] == "Pending"
    assert client.post(
        f"/api/refunds/{new['order_id']}", json={"status": "Approved"}
    ).is_success
    result = client.get(customer).json()
    assert result["order"]["status"] == "Refunded"
    assert result["refund"] == "Approved"
    assert client.get("/api/chat/1").json()["refund"] == "Pending"
