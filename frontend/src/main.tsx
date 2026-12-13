import CustomerChat from "./CustomerChat";
import { usePolling } from "./usePolling";
import InboxList from "./InboxList";
import RefundPanel from "./RefundPanel";
import { useEffect, useReducer, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  BookOpen,
  ChevronRight,
  Inbox,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  api,
  money,
  type Run,
  type Thread,
  type Ticket,
  type Workspace,
} from "./api";
import { Avatar, Logo, Modal, Sources } from "./shared";
import Conversation from "./Conversation";
import Copilot from "./Copilot";
import HistoryPanel from "./HistoryPanel";
import "@fontsource-variable/inter/index.css";
import "./style.css";

const titles: Record<string, string> = {
  customer: "Customer chat",
  incoming: "Simulate customer message",
  history: "Agent execution history",
  review: "Refund approval",
  approvals: "Refund approvals",
  policies: "Company policies",
  account: "Your workspace",
  address: "Edit shipping address",
  cancel: "Cancel order",
  request: "Request a refund",
};
const requestedTicket = Number(
  new URLSearchParams(location.search).get("ticket"),
);

function App() {
  const [data, setData] = useState<Workspace>();
  const [id, setId] = useState(0);
  const [detail, setDetail] = useState<Thread>();
  const [modal, setModal] = useState("");
  const [tab, setTab] = useState("ai");
  const [pane, setPane] = useState(requestedTicket ? "chat" : "list");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("Open");
  const [search, setSearch] = useState("");
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [value, setValue] = useState("");
  const [login, setLogin] = useState(false);
  const [revision, refresh] = useReducer((n: number) => n + 1, 0);
  const [chatLink, setChatLink] = useState("");
  const ticket = data?.tickets.find((t) => t.id === id);
  const path = "/tickets/" + id;
  const draft = drafts[id] || "";
  const write = (v: string) => setDrafts((old) => ({ ...old, [id]: v }));
  const close = () => {
    setModal("");
    setValue("");
  };
  const open = (name: string) => {
    setValue(name === "address" ? detail?.order.address || "" : "");
    setModal(name);
  };
  const showError = (e: Error) => {
    if (e.message === "Unauthorized") {
      if (sessionStorage.getItem("key")) setError("Check your workspace key.");
      setLogin(true);
      setData(undefined);
      return;
    }
    setError(e.message);
  };
  usePolling<Workspace>(
    login ? null : "/workspace",
    revision,
    api,
    (workspace) => {
      setData(workspace);
      if (!id) {
        const requested = workspace.tickets.find(
          (t) => t.id === requestedTicket,
        );
        if (requested?.closed) setFilter("Closed");
        setId(
          (
            requested ||
            workspace.tickets.find((t) => !t.closed) ||
            workspace.tickets[0]
          ).id,
        );
      }
    },
    showError,
  );
  usePolling<Thread>(
    id && !login ? path : null,
    revision,
    api,
    setDetail,
    showError,
  );
  function openCustomerChat() {
    const url = "/chat?ticket=" + id;
    if (data?.role === "Demo reviewer") {
      window.open(url, "_blank", "noopener");
      return;
    }
    setError("");
    setChatLink("");
    open("customer");
  }
  useEffect(() => {
    if (modal !== "customer") return;
    let active = true;
    api<{ token: string }>(path + "/chat-access", {})
      .then(({ token }) => {
        if (active) setChatLink("/chat?ticket=" + id + "#" + token);
      })
      .catch((e) => {
        if (active) showError(e);
      });
    return () => {
      active = false;
    };
  }, [modal, id]);
  async function mutate(
    route: string,
    payload: object,
    method = "POST",
    done?: () => void,
  ) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await api<Run | null>(route, payload, method);
      if (result?.failed) setError(result.reply);
      else {
        done?.();
        close();
      }
    } catch (e) {
      showError(e as Error);
    } finally {
      setBusy(false);
      refresh();
    }
  }
  function select(t: Ticket, review = false) {
    if (busy) return;
    setId(t.id);
    setTab("ai");
    setPane("chat");
    if (t.unread)
      void api("/tickets/" + t.id, { field: "unread", value: false }, "PATCH")
        .then(() => refresh())
        .catch(showError);
    if (review) open("review");
    else close();
  }
  function flag(field: "closed" | "starred" | "unread", checked: boolean) {
    void mutate(path, { field, value: checked }, "PATCH", () => {
      if (field === "closed") {
        const next = data?.tickets.find(
          (t) => t.id !== id && t.closed !== checked,
        );
        if (next) setId(next.id);
        else setFilter(checked ? "Closed" : "Open");
        setPane("list");
      }
    });
  }
  function ask(body: string) {
    setTab("ai");
    setPane("side");
    void mutate(path + "/ask", { body });
  }
  const alert = error && (
    <div className="alert" role="alert">
      {error}
      <button onClick={() => setError("")}>
        <X />
      </button>
    </div>
  );
  if (login)
    return (
      <form
        className="login"
        onSubmit={(e) => {
          e.preventDefault();
          sessionStorage.setItem("key", value.trim());
          setLogin(false);
          setValue("");
          setError("");
          refresh();
        }}
      >
        <Logo />
        <h2>Support Buddy</h2>
        <input
          required
          type="password"
          placeholder="Workspace key"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <button className="primary">Sign in</button>
        {error && <p>{error}</p>}
      </form>
    );
  if (!data || !ticket)
    return (
      <div className="login">
        <Logo />
        {error || "Opening your inbox…"}
        {error && <button onClick={() => location.reload()}>Retry</button>}
      </div>
    );
  const current = detail?.order.ticket === id ? detail : undefined;
  const pending = data.refunds.filter((r) => r.refund.status === "Pending");
  const review = current?.refund;
  const order = current?.order;
  const showSide = (target: string) => {
    setTab(target);
    setPane("side");
  };
  return (
    <div className={"workspace pane-" + pane}>
      <nav>
        <button
          aria-label="Support Buddy inbox"
          title="Support Buddy"
          onClick={() => {
            setPane("list");
            setFilter("Open");
          }}
        >
          <Logo />
        </button>
        <div className="nav-items">
          <button
            className="selected"
            aria-label="Inbox"
            title="Inbox"
            onClick={() => {
              setPane("list");
              setFilter("Open");
              setSearch("");
            }}
          >
            <Inbox />
          </button>
          <button
            aria-label="Refund approvals"
            title="Refund approvals"
            onClick={() => open("approvals")}
          >
            <ShieldCheck />
            {pending.length > 0 && <i />}
          </button>
          <button
            aria-label="Agent execution history"
            title="Agent execution history"
            onClick={() => open("history")}
          >
            <Activity />
          </button>
          <button
            aria-label="Company policies"
            title="Company policies"
            onClick={() => open("policies")}
          >
            <BookOpen />
          </button>
        </div>
        <button
          className="account"
          aria-label="Your workspace"
          title="Your workspace"
          onClick={() => open("account")}
        >
          <Avatar id={0} online />
        </button>
      </nav>
      <InboxList
        tickets={data.tickets}
        openCustomerChat={openCustomerChat}
        id={id}
        select={select}
        filter={filter}
        setFilter={setFilter}
        search={search}
        setSearch={setSearch}
      />
      {current && (
        <>
          <Conversation
            key={id}
            openCustomerChat={openCustomerChat}
            incoming={
              data.role === "Demo reviewer" ? () => open("incoming") : undefined
            }
            ticket={ticket}
            detail={current}
            draft={draft}
            write={write}
            busy={busy}
            flag={flag}
            send={() =>
              mutate(path + "/messages", { body: draft }, "POST", () =>
                write(""),
              )
            }
            back={() => setPane("list")}
            side={() => showSide("ai")}
            details={() => showSide("details")}
            ask={() => ask("Draft a reply to the customer")}
            history={() => open("history")}
          />
          <Copilot
            key={"side" + id}
            ticket={ticket}
            detail={current}
            tab={tab}
            setTab={setTab}
            hide={() => setPane("chat")}
            ask={ask}
            insert={(reply) => {
              write(draft ? draft + "\n" + reply : reply);
              setPane("chat");
            }}
            open={open}
            busy={busy}
          />
        </>
      )}
      {modal && (
        <Modal title={titles[modal]} close={close} wide={modal === "history"}>
          {modal === "history" && <HistoryPanel tickets={data.tickets} />}
          {modal === "policies" && <Sources docs={data.policies} />}
          {modal === "account" && (
            <>
              <div className="person">
                <Avatar id={0} />
                <b>{data.role}</b>
              </div>
              <p>
                Support Buddy · {data.live ? "Claude Agent SDK" : "Local demo"}
              </p>
              {data.role !== "Demo reviewer" && (
                <button
                  className="secondary"
                  onClick={() => {
                    sessionStorage.removeItem("key");
                    location.reload();
                  }}
                >
                  Sign out
                </button>
              )}
            </>
          )}
          {modal === "approvals" &&
            data.refunds.map(({ order: o, refund: r }) => {
              const t = data.tickets.find((t) => t.id === o.ticket)!;
              return (
                <button
                  className="refund row"
                  key={o.id}
                  onClick={() => select(t, true)}
                >
                  <Avatar id={t.id} />
                  <span>
                    <b>{t.name}</b>
                    <small>
                      #{o.id} · {money(o.cents)} · {r.status}
                    </small>
                  </span>
                  <ChevronRight />
                </button>
              );
            })}
          {modal === "review" && review && order && (
            <RefundPanel
              ticket={ticket}
              review={review}
              order={order}
              data={data}
              busy={busy}
              decide={(status) => mutate("/refunds/" + order.id, { status })}
            />
          )}
          {modal === "cancel" && (
            <>
              <p>
                Cancel order #{order?.id} for {ticket.name}? This action is
                permanent.
              </p>
              <div className="actions">
                <button onClick={close}>Keep order</button>
                <button
                  className="danger"
                  disabled={busy}
                  onClick={() => mutate(path + "/cancel", {})}
                >
                  Cancel order
                </button>
              </div>
            </>
          )}
          {modal === "customer" && (
            <>
              <p>
                This private link lets you read and send messages as{" "}
                {ticket.name} for one hour.
              </p>
              <div className="actions">
                {chatLink ? (
                  <a
                    className="primary chat-link"
                    href={chatLink}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open customer chat ↗
                  </a>
                ) : (
                  !error && "Preparing chat…"
                )}
              </div>
            </>
          )}
          {modal === "incoming" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void mutate(path + "/incoming", { body: value });
              }}
            >
              <p>Message from {ticket.name}</p>
              <textarea
                required
                maxLength={3000}
                autoFocus
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
              <div className="actions">
                <button className="primary" disabled={busy}>
                  Add message
                </button>
              </div>
            </form>
          )}
          {(modal === "address" || modal === "request") && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (modal === "address")
                  void mutate(path + "/order", { address: value }, "PATCH");
                else void mutate(path + "/ask", { body: value, submit: true });
              }}
            >
              <p>
                {modal === "address" ? "New address" : "Reason for refund"} · #
                {order?.id}
              </p>
              <textarea
                required
                minLength={6}
                maxLength={240}
                autoFocus
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
              <div className="actions">
                <button className="primary" disabled={busy}>
                  {modal === "address" ? "Save address" : "Submit for review"}
                </button>
              </div>
            </form>
          )}
          {alert}
        </Modal>
      )}
      {!modal && alert}
    </div>
  );
}
const customer = location.pathname.replace(/\/$/, "") === "/chat";
if (customer) document.title = "Support Buddy · Customer chat";
createRoot(document.getElementById("root")!).render(
  customer ? <CustomerChat /> : <App />,
);
