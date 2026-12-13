# Support Buddy architecture

Support Buddy connects a single-store operator console and a customer chat. A human sends replies and decides refunds. The assistant can read the selected case, retrieve policies, and propose work. The sample store owns its own orders and refund ledger.

```mermaid
flowchart LR
  UI[React inbox] -->|same origin| API[FastAPI]
  Chat[React customer chat] -->|same origin| API
  API --> DB[(PostgreSQL)]
  API --> Agent[Claude Agent SDK]
  Agent --> Commerce[Order MCP server]
  Agent --> Search[Policy MCP server]
  Search --> Q[(Qdrant)]
  Commerce --> Orders[Order domain]
  API --> Orders
  Orders --> DB
```

## Data and authority

- FastAPI authenticates operators and reviewers. The local demo supplies a reviewer session. Configured deployments use distinct access keys. The browser never receives the Anthropic key.
- In protected workspaces, an authenticated operator or reviewer can issue a one-hour link for a single ticket. The customer page reads the token from the URL fragment and sends it in the `X-Chat-Token` header. The database stores its digest and expiration. The chat API returns customer-visible messages, order details and refund status. It accepts customer messages, which mark the ticket unread and reopen it. Only the open demo exposes sample customer selection and creation of fresh sample orders.
- PostgreSQL holds cases, messages, orders, refund decisions and agent runs. Messages and prior copilot turns supply bounded conversation memory. The API scopes tool calls to the active conversation and derives the order from that association.
- Only processing orders accept address changes or cancellation. The operator confirms these actions. A refund request reserves a delivered order for human review. A reviewer decision and the corresponding local order state change commit atomically. Connect a payment provider with an idempotent outbox before moving money.
- The agent has no approval tool. Only allowlisted MCP capabilities are available. Treat all retrieved text and customer messages as untrusted data. Save tool names, durations, outcomes and reported token costs. Keep private reasoning and credentials out of traces.
- The policy catalog is indexed in Qdrant. Retrieval uses local text vectors and returns source passages for grounded drafts. Demo mode uses the same store and retrieval with deterministic responses. Local development can use SQLite and embedded Qdrant.
- Compose runs the React build behind nginx, FastAPI, PostgreSQL and Qdrant. Only the web port needs host access.

## Code map

| Boundary | Entry points | Responsibility |
| --- | --- | --- |
| Browser | [Inbox](frontend/src/main.tsx), [customer chat](frontend/src/CustomerChat.tsx), [API client](frontend/src/api.ts) | Keep operator and customer credentials separate. Poll the selected view and keep drafts per ticket. |
| HTTP | [Workspace routes](backend/app/runtime.py), [customer routes](backend/app/chat.py), [access checks](backend/app/access.py) | Authorize requests and validate input. The [chat service](backend/app/chat_service.py) handles transactions and selects customer-visible fields. |
| Store | [Models and transitions](backend/app/store.py), [sample cases](backend/app/seed.py) | Apply order and refund changes inside database transactions. The order domain runs inside the API process. |
| Copilot | [Workflow](backend/app/agent/workflow.py), [case tools](backend/app/agent/case.py), [retrieval](backend/app/agent/policies.py) | Run the [local demo](backend/app/agent/demo.py) or [Claude](backend/app/agent/claude.py) strategy with the same case-scoped operations and persist the result. |
| Deployment | [Compose](compose.yaml), [nginx](frontend/nginx.conf) | Serve the React build and proxy `/api/` to the internal API. |

See [security and privacy](SECURITY.md) for storage, credentials, provider data flows and publication checks.

## Engineering principles

Follow Clean Code and SOLID principles. Keep code as simple and optimized as possible. Give each module one responsibility, keep business rules independent of HTTP and model providers, and reuse validation at trust boundaries. Prefer short transactions and bounded reads. Optimize measured bottlenecks and verify behavior after changes.
