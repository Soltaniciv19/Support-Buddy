import { useEffect, useReducer, useRef, useState } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  ChevronDown,
  CircleDollarSign,
  MapPin,
  MessageSquarePlus,
  Package,
  Smile,
} from "lucide-react";
import {
  AccessDenied,
  customerApi,
  money,
  type CustomerThread,
  type DemoChats,
} from "./api";
import Messages from "./Messages";
import NewChat from "./NewChat";
import { Avatar, Logo, Modal } from "./shared";
import { usePolling } from "./usePolling";
import "./customer.css";

function OrderSummary({ thread }: { thread: CustomerThread }) {
  const { order, refund } = thread;
  return (
    <section className="order-summary">
      <img className="parcel" src="/parcel.svg" alt="" />
      <div className="order-heading">
        <h2>Order #{order.id}</h2>
        <span className={"order-state " + order.status}>{order.status}</span>
      </div>
      <p>{order.product}</p>
      <strong>{money(order.cents)}</strong>
      <div className="shipping">
        <MapPin />
        <div>
          <h3>Shipping address</h3>
          <p>{order.address}</p>
        </div>
      </div>
      {refund && (
        <div className="refund-state" role="status">
          <CircleDollarSign />
          <div>
            <h3>Refund status</h3>
            <p>{refund === "Pending" ? "Pending review" : refund}</p>
          </div>
        </div>
      )}
    </section>
  );
}

type ComposerProps = {
  value: string;
  change: (value: string) => void;
  send: () => void;
  busy: boolean;
};

function Composer({ value, change, send, busy }: ComposerProps) {
  const [emoji, setEmoji] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = input.current!;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + "px";
  }, [value]);
  return (
    <form
      className="customer-compose"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <textarea
        ref={input}
        rows={1}
        value={value}
        maxLength={3000}
        readOnly={busy}
        onChange={(e) => change(e.target.value)}
        placeholder="Type a message…"
        aria-label="Message"
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            send();
          }
        }}
      />
      <div
        className="popup-wrap"
        onKeyDown={(e) => {
          if (e.key === "Escape") setEmoji(false);
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setEmoji(false);
        }}
      >
        <button
          type="button"
          aria-label="Emoji"
          aria-expanded={emoji}
          onClick={() => setEmoji(!emoji)}
          disabled={busy}
        >
          <Smile size={21} />
        </button>
        {emoji && (
          <div className="popup emoji up">
            {["😊", "🙌", "👋", "💜", "👍"].map((face) => (
              <button
                type="button"
                key={face}
                onClick={() => {
                  if (value.length + face.length <= 3000) change(value + face);
                  setEmoji(false);
                  input.current?.focus();
                }}
              >
                {face}
              </button>
            ))}
          </div>
        )}
      </div>
      <button
        className="primary"
        disabled={busy || !value.trim()}
        aria-label={busy ? "Sending" : "Send message"}
      >
        {busy ? "…" : <ArrowUp size={21} />}
      </button>
    </form>
  );
}

const initialTicket =
  Number(new URLSearchParams(location.search).get("ticket")) || 1;

export default function CustomerChat() {
  const [id, setId] = useState(initialTicket);
  const [demo, setDemo] = useState<DemoChats>();
  const [thread, setThread] = useState<CustomerThread>();
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState("");
  const [error, setError] = useState("");
  const [syncError, setSyncError] = useState("");
  const [denied, setDenied] = useState(false);
  const [revision, refresh] = useReducer((n: number) => n + 1, 0);
  const path = "/chat/" + id;
  const draft = drafts[id] || "";
  const write = (value: string) =>
    setDrafts((prev) => ({ ...prev, [id]: value }));

  useEffect(() => {
    if (!location.hash) {
      customerApi<DemoChats>("/demo/chats")
        .then(setDemo)
        .catch((e) => setError(e.message));
    }
  }, []);

  usePolling<CustomerThread>(
    denied ? null : path,
    revision,
    customerApi,
    (data) => {
      setThread(data);
      setSyncError("");
    },
    (e) => {
      if (e instanceof AccessDenied) {
        setDenied(true);
        setThread(undefined);
      }
      setSyncError(e.message);
    },
  );

  function choose(ticket: number) {
    if (ticket === id) return;
    history.replaceState(null, "", "/chat?ticket=" + ticket);
    setThread(undefined);
    setError("");
    setSyncError("");
    setId(ticket);
    setModal("");
  }

  async function send() {
    if (!draft.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      await customerApi(path + "/messages", { body: draft });
      write("");
      refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!thread)
    return (
      <div className="login">
        <Logo />
        {error || syncError || "Opening your chat…"}
        {(error || syncError) && (
          <button className="secondary" onClick={() => location.reload()}>
            Retry
          </button>
        )}
      </div>
    );

  return (
    <div className="customer">
      <header className="customer-top">
        <div className="brand">
          <Logo /> Support Buddy
        </div>
        {demo && (
          <>
            <a
              className="agent-link"
              href={"/?ticket=" + id}
              target="_blank"
              rel="noopener noreferrer"
            >
              Agent inbox <ArrowUpRight size={16} />
            </a>
            <span className="customer-divider" />
          </>
        )}
        <label className="customer-name">
          <Avatar id={id} size={34} />
          <span>{thread.name}</span>
          {demo && (
            <>
              <ChevronDown size={15} />
              <select
                aria-label="Switch customer conversation"
                disabled={busy}
                value={id}
                onChange={(e) => choose(Number(e.target.value))}
              >
                {demo.tickets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · #{t.order_id}
                  </option>
                ))}
              </select>
            </>
          )}
        </label>
      </header>
      <main className="customer-panel">
        <aside className="customer-order scroll">
          <OrderSummary thread={thread} />
        </aside>
        <section className="customer-chat">
          <header>
            <Avatar id={0} size={42} />
            <div>
              <h1>Customer support</h1>
              <small className={syncError || thread.closed ? "inactive" : ""}>
                {syncError
                  ? "Disconnected"
                  : thread.closed
                    ? "Chat closed"
                    : "Connected"}
              </small>
            </div>
            <button
              className="mobile-order secondary"
              onClick={() => setModal("order")}
              aria-label="View order details"
            >
              <Package /> #{thread.order.id}
            </button>
            {demo && (
              <button
                className="start-chat secondary"
                disabled={busy}
                aria-label="New chat"
                title="New chat"
                onClick={() => setModal("new")}
              >
                <MessageSquarePlus />
                <span>New chat</span>
              </button>
            )}
          </header>
          <Messages
            key={id}
            customer
            messages={thread.messages}
            ticketId={id}
          />
          <footer>
            {(error || syncError) && <p role="alert">{error || syncError}</p>}
            {thread.closed && <p>Send a message to reopen this chat.</p>}
            <Composer
              key={id}
              value={draft}
              change={write}
              send={send}
              busy={busy}
            />
          </footer>
        </section>
      </main>
      {modal === "order" && (
        <Modal title="Your order" close={() => setModal("")}>
          <OrderSummary thread={thread} />
        </Modal>
      )}
      {modal === "new" && demo && (
        <NewChat
          profiles={demo.profiles}
          close={() => setModal("")}
          created={(ticket) => {
            setDemo({ ...demo, tickets: [...demo.tickets, ticket] });
            choose(ticket.id);
          }}
        />
      )}
    </div>
  );
}
