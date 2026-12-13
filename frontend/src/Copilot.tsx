import { useState } from "react";
import {
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  History,
  Package,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  SquarePen,
  UserRound,
  X,
} from "lucide-react";
import { date, money, type Thread, type Ticket } from "./api";
import { Sources } from "./shared";

type Props = {
  ticket: Ticket;
  detail: Thread;
  tab: string;
  setTab: (tab: string) => void;
  hide: () => void;
  ask: (question: string) => void;
  insert: (reply: string) => void;
  open: (name: string) => void;
  busy: boolean;
};
export default function Copilot({
  ticket,
  detail,
  tab,
  setTab,
  hide,
  ask,
  insert,
  open,
  busy,
}: Props) {
  const [question, setQuestion] = useState("");
  const [copied, setCopied] = useState(false);
  const { order, refund, runs } = detail;
  const last = runs.at(-1);
  const stale =
    last &&
    ((detail.messages.at(-1)?.created ?? 0) > last.created ||
      (refund?.decided ?? 0) > last.created);
  const draft = last?.question.startsWith("Draft a reply");
  const generate = () => ask("Draft a reply to the customer");
  const review = refund ? (
    <button className="refund" onClick={() => open("review")}>
      <span className="shield">
        <ShieldCheck />
      </span>
      <span>
        <b>
          {refund.status === "Pending"
            ? "Refund approval"
            : "Refund " + refund.status.toLowerCase()}
        </b>
        <small>
          {money(order.cents)} ·{" "}
          {refund.status === "Pending"
            ? "Pending review"
            : "Order #" + order.id}
        </small>
      </span>
      <ChevronRight size={17} />
    </button>
  ) : order.status === "Delivered" ? (
    <button className="secondary full" onClick={() => open("request")}>
      <ShieldCheck />
      Request refund
    </button>
  ) : null;
  return (
    <aside className="copilot">
      <header className="bar tabs">
        <button
          className={tab === "ai" ? "active" : ""}
          onClick={() => setTab("ai")}
        >
          <Sparkles />
          AI Copilot
        </button>
        <button
          className={tab === "details" ? "active" : ""}
          onClick={() => setTab("details")}
        >
          <UserRound />
          Details
        </button>
        <button
          className="history"
          aria-label="Agent history"
          onClick={() => open("history")}
        >
          <History />
        </button>
        <button
          className="side-toggle"
          aria-label="Hide copilot"
          onClick={hide}
        >
          <X />
        </button>
      </header>
      {tab === "details" ? (
        <div className="side-body scroll">
          <h3>
            <Package />
            Order #{order.id}
          </h3>
          <div className="order-card">
            <h4>{order.product}</h4>
            <dl>
              <dt>Customer</dt>
              <dd>{ticket.name}</dd>
              <dt>Total</dt>
              <dd>{money(order.cents)}</dd>
              <dt>Status</dt>
              <dd>{order.status}</dd>
              {order.delivered && (
                <>
                  <dt>Delivered</dt>
                  <dd>{date(order.delivered)}</dd>
                </>
              )}
            </dl>
            <h4>Shipping address</h4>
            <p>{order.address}</p>
            {order.status === "Processing" && (
              <>
                <button
                  className="secondary full"
                  onClick={() => open("address")}
                >
                  Edit address
                </button>
                <button className="danger full" onClick={() => open("cancel")}>
                  Cancel order
                </button>
              </>
            )}
          </div>
          {review}
        </div>
      ) : (
        <>
          <div className="side-body scroll">
            {last && !draft && <div className="question">{last.question}</div>}
            <div className="buddy-title">
              <span className="spark">
                <Sparkles size={18} />
              </span>
              <h3>{last && !draft ? "Buddy" : "Suggested reply"}</h3>
              <button
                title="Generate reply"
                aria-label="Generate reply"
                onClick={generate}
                disabled={busy}
              >
                <RefreshCw size={16} />
              </button>
            </div>
            {busy ? (
              <div className="suggestion">Working on your request…</div>
            ) : last && !stale ? (
              <>
                <div className="suggestion">
                  <p>{last.reply}</p>
                  {!last.failed && (
                    <div className="suggestion-actions">
                      <button
                        className="secondary"
                        onClick={() => insert(last.reply)}
                      >
                        <SquarePen />
                        Add to reply
                      </button>
                      <button
                        className="secondary"
                        aria-label="Copy response"
                        onClick={async () => {
                          await navigator.clipboard.writeText(last.reply);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 1600);
                        }}
                      >
                        {copied ? <Check /> : <Copy />}
                      </button>
                    </div>
                  )}
                </div>
                {last.sources.length > 0 && (
                  <section className="citations">
                    <h4>
                      Sources <span>{last.sources.length}</span>
                    </h4>
                    <Sources docs={last.sources} />
                  </section>
                )}
              </>
            ) : (
              <button className="secondary full" onClick={generate}>
                <Sparkles />
                Draft a reply
              </button>
            )}
            {review}
          </div>
          <form
            className="ask"
            onSubmit={(e) => {
              e.preventDefault();
              if (question.trim()) {
                ask(question);
                setQuestion("");
              }
            }}
          >
            <input
              aria-label="Ask Buddy"
              placeholder="Ask Buddy anything…"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={3000}
            />
            <button
              className="primary"
              disabled={!question.trim() || busy}
              aria-label="Ask"
            >
              <ArrowUp />
            </button>
          </form>
        </>
      )}
    </aside>
  );
}
