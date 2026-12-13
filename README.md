# Support Buddy

Support Buddy is a customer support inbox for online stores. An operator can look up an order, change a shipping address, cancel a processing order and ask a copilot to draft a reply from company policies. Refund requests go to a human reviewer.

[Quick start](#run-locally) · [Test a conversation](#test-both-sides-of-a-conversation) · [Configuration](#configuration) · [Development](#development) · [Architecture](arhitecture.md) · [Before publishing](SECURITY.md#before-publishing)

**Use fictional data only.** The local demo gives everyone who can reach it reviewer access, including access to previously stored conversations. Keep it on loopback. Read the [data handling guide](SECURITY.md) before enabling Claude or sharing a chat link.

## Agent inbox

![Customer conversation with an attached photo, a suggested reply and two policy sources](docs/screenshots/customer-conversation.png)

## Run locally

For a fresh database, install Docker with Compose and OpenSSL. Run these commands in a shell from the project root.

```sh
sh scripts/init-env.sh
docker compose up -d --build
```

The first command creates a private `.env` from [.env.example](.env.example) with a random PostgreSQL password. It refuses to overwrite an existing file. Run it once. For an existing database, keep the password used when the volume was created. See [existing installations](#existing-installations).

Open [Support Buddy](http://127.0.0.1:8080) after the API starts. The first launch seeds nine sample conversations, orders, a pending refund and five local agent runs. Stop the stack with `docker compose down`. PostgreSQL and Qdrant keep their data in named volumes.

The default demo runs on loopback with reviewer access and deterministic replies. It works without an API key. Messages, orders and full refunds are recorded in the sample store. External chat delivery and payment settlement require provider integrations.

## Test both sides of a conversation

Open [Customer chat](http://127.0.0.1:8080/chat) or select a thread in the inbox and choose **Customer chat**. On a phone, use **More options → Open customer chat** inside the thread.

![Customer view with order details and the shared conversation](docs/screenshots/customer-chat.png)

1. In the local demo, switch conversations with the customer menu or choose **New chat**. For a fresh refund test, select Olivia Bennett, keep **Refund**, and describe the issue. **Start chat** creates a separate sample order and an unread ticket.
2. Choose **Agent inbox** to open that ticket in a second tab. Select **Request refund**, enter a reason and submit it for review. The customer sees the pending status. Only a reviewer can approve or decline.
3. After the decision, choose **Draft with AI**, inspect the sources, then **Add to reply**. Edit and **Send** the reply. The customer sees the order status and sent messages. Drafts, tool runs and review notes stay in the inbox.
4. Close the ticket. Send a follow-up in customer chat to reopen it. Enter sends a message and Shift+Enter adds a line. Both tabs refresh every three seconds while visible and when you return to them.

In a key-protected workspace, sign in to the inbox and choose **Customer chat** for an existing ticket. **Open customer chat** opens a private link valid for one hour. Anyone with the link can view that order and chat as its customer. The customer switcher, new sample orders and agent shortcut are available only in the open local demo.

### Try a case

1. Open Olivia Bennett’s thread. Expand **Refund policy** to inspect the source, then choose **Add to reply**. Edit the draft before sending it.
2. Open **Refund approval** and approve or decline the request. Generate a fresh draft to see the decision reflected in the reply.
3. Search for `#10480` and open **Details** to change Sophia’s shipping address. Daniel’s order `#10479` can be cancelled. Changes persist across restarts.
4. Open Isabella’s order and choose **Request refund** to create another review. The shield in the navigation rail opens the review queue.
5. Use **More options → Simulate customer message** in demo mode to continue a conversation. The authenticated `POST /api/tickets/{id}/incoming` endpoint accepts a JSON object with a `body` string.
6. Use the activity icon to inspect tool calls, timings, token totals and reported costs.

## Refund approval

![Reviewer deciding the full refund for order 10482](docs/screenshots/refund-approval.png)

The server allows one full refund request per delivered order. Approval updates the request and order in one transaction. Declining keeps the order delivered. An operator can request review. Only a reviewer can make the decision.

## Agent execution history

![Execution history showing tool timings and the local demo cost](docs/screenshots/agent-execution-history.png)

The latest 100 runs are expandable. Totals cover all stored runs. Demo runs use zero model tokens. Claude runs record SDK-reported USD cost when available and include input, output and cache tokens. The SDK has a seven-turn limit and a $0.50 budget per run.

## Configuration

Compose reads the root `.env` file. Shell environment variables can override it. After changes, run `docker compose up -d`. Use `docker compose config --quiet` to validate settings without printing credentials.

| Variable | Purpose |
| --- | --- |
| `POSTGRES_PASSWORD` | Required by Compose. Use a unique hex value because the API includes it in a connection URL. |
| `PORT` | Host port on `127.0.0.1`, default `8080`. |
| `DEMO_MODE` | Only the literal `true` with all three keys empty opens the sample workspace. |
| `OPERATOR_KEY` | Signs in an operator who can handle conversations and submit refund requests. |
| `REVIEWER_KEY` | Grants operator access plus refund decisions. Use a separate random key. |
| `ANTHROPIC_API_KEY` | Enables live Claude runs when set. Leave empty for deterministic local replies. |
| `CLAUDE_MODEL` | Claude model or alias, default `sonnet`. |

### Protect the workspace

Set `DEMO_MODE=false` and generate two different workspace keys by running `openssl rand -hex 32` twice. Save them as `OPERATOR_KEY` and `REVIEWER_KEY` in the private `.env`. Restart with `docker compose up -d` and sign in with the appropriate key. You can test both roles with local replies. With demo access disabled and both workspace keys empty, nobody can sign in.

### Enable Claude

Protect the workspace first. Add `ANTHROPIC_API_KEY` to the private `.env` and run `docker compose up -d`. The key stays on the server. Live requests send [case data to the provider](SECURITY.md#what-leaves-the-machine) and may incur charges.

Click **Draft with AI** or ask a question to start a new Claude run. The initial sample runs always use the local demo. Each run receives the last 20 conversation messages and up to four recent copilot exchanges for that case. Two in-process MCP servers expose case-scoped tools.

| Server | Tool | Access |
| --- | --- | --- |
| orders | `lookup_order` | Read the linked order and refund status |
| orders | `request_refund` | Available only during an explicit submission for review |
| knowledge | `search_policies` | Retrieve up to two source passages from Qdrant |

The agent can draft a reply. The operator controls sending, address changes and cancellation. The SDK has built-in tools disabled. See the [Claude Agent SDK custom tools guide](https://code.claude.com/docs/en/agent-sdk/custom-tools).

## Development

The React and TypeScript client uses Vite. FastAPI uses SQLAlchemy and PostgreSQL. The policy index uses hashed word-frequency vectors and cosine similarity in Qdrant. Edit [the policy catalog](backend/app/agent/policies.json) and rebuild the API to index a revised catalog. See the [architecture](arhitecture.md) for service boundaries and [AGENTS.md](AGENTS.md) for coding guidelines.

For development outside Docker, install Python 3.12, uv and Node.js 24. Run the API and frontend in separate terminals. With no database or Qdrant URL, the API uses a local SQLite file and in-memory Qdrant.

```sh
uv run --directory backend --python 3.12 uvicorn app.runtime:app --reload
```

```sh
npm ci --prefix frontend
npm run dev --prefix frontend
```

Visit [the development inbox](http://127.0.0.1:5173), [customer chat](http://127.0.0.1:5173/chat) and [the API documentation](http://127.0.0.1:8000/docs). Vite proxies `/api` to FastAPI. The standalone API reads its process environment. To use the root configuration, add `--env-file ../.env` after `--reload`. Set `DATABASE_URL` and `QDRANT_URL` only to override the standalone defaults. Compose supplies its own internal URLs.

### Checks

```sh
uv run --directory backend pytest -q
uv run --directory backend ruff check app tests
npm run build --prefix frontend
docker compose config --quiet
```

Check the inbox, refund dialog, run history and customer chat at desktop and phone widths. Before committing, follow the [publication checklist](SECURITY.md#before-publishing).

### Existing installations

If you previously started Compose without a password setting, put the existing database password in your private `.env` as `POSTGRES_PASSWORD` before running Compose again. Changing the file alone cannot rotate a password in an initialized volume. Keep the original volume until you have verified your data.

For a separate clean demo, use a fresh checkout, run `sh scripts/init-env.sh`, then start it with `PORT=8081 docker compose -p buddy-sandbox up -d --build`. The separate project name gives the demo its own volumes. Stop it with `docker compose -p buddy-sandbox down`.

## Sample data and assets

The [seed data](backend/app/seed.py) defines fictional names, addresses, messages and orders. The bundled portraits come from [Random User](https://randomuser.me/). The headphones photo was generated for this demo. The screenshots show the seeded workspace.
