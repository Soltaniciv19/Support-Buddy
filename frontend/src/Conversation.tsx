import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Ellipsis,
  MessageSquareText,
  PanelRight,
  RotateCcw,
  Send,
  Smile,
  Sparkles,
  Star,
  Zap,
} from "lucide-react";
import type { Thread, Ticket } from "./api";
import Messages from "./Messages";
import { Avatar } from "./shared";

type Props = {
  openCustomerChat: () => void;
  incoming?: () => void;
  ticket: Ticket;
  detail: Thread;
  draft: string;
  write: (v: string) => void;
  send: () => void;
  busy: boolean;
  flag: (field: "closed" | "starred" | "unread", value: boolean) => void;
  back: () => void;
  side: () => void;
  details: () => void;
  ask: () => void;
  history: () => void;
};
export default function Conversation({
  openCustomerChat,
  incoming,
  ticket,
  detail,
  draft,
  write,
  send,
  busy,
  flag,
  back,
  side,
  details,
  ask,
  history,
}: Props) {
  const [menu, setMenu] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const toggle = (name: string) => setMenu(menu === name ? "" : name);
  useEffect(() => {
    const dismiss = (e: Event) => {
      if (!(e.target as HTMLElement).closest(".popup-wrap")) setMenu("");
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);
  const insert = (value: string) => {
    write(draft + value);
    setMenu("");
    input.current?.focus();
  };
  return (
    <main className="chat">
      <header className="bar">
        <button
          className="mobile-only"
          onClick={back}
          aria-label="Back to inbox"
        >
          <ArrowLeft />
        </button>
        <Avatar id={ticket.id} size={39} online={ticket.id === 1} />
        <div className="identity">
          <h2>{ticket.name}</h2>
          <button className="under" onClick={details}>
            Order #{detail.order.id}
            <ChevronDown size={13} />
          </button>
        </div>
        <button
          className={"star " + (ticket.starred ? "gold" : "")}
          onClick={() => flag("starred", !ticket.starred)}
          aria-label="Star conversation"
        >
          <Star fill={ticket.starred ? "currentColor" : "none"} />
        </button>
        <div className="popup-wrap">
          <button onClick={() => toggle("more")} aria-label="More options">
            <Ellipsis />
          </button>
          {menu === "more" && (
            <div className="popup">
              <button
                onClick={() => {
                  setMenu("");
                  openCustomerChat();
                }}
              >
                Open customer chat
              </button>
              {incoming && (
                <button
                  onClick={() => {
                    incoming();
                    setMenu("");
                  }}
                >
                  Simulate customer message
                </button>
              )}
              <button
                onClick={() => {
                  details();
                  setMenu("");
                }}
              >
                Order details
              </button>
              <button
                onClick={() => {
                  history();
                  setMenu("");
                }}
              >
                Agent history
              </button>
              <button
                onClick={() => {
                  flag("unread", !ticket.unread);
                  setMenu("");
                }}
              >
                Mark {ticket.unread ? "read" : "unread"}
              </button>
            </div>
          )}
        </div>
        <button className="dark" onClick={() => flag("closed", !ticket.closed)}>
          {ticket.closed ? <RotateCcw /> : <Check />}
          {ticket.closed ? "Reopen" : "Close"}
        </button>
        <button
          className="side-toggle"
          aria-label="Open copilot"
          onClick={side}
        >
          <PanelRight />
        </button>
      </header>
      <Messages messages={detail.messages} ticketId={ticket.id} />
      {ticket.closed ? (
        <div className="closed">Conversation closed</div>
      ) : (
        <div className="composer">
          <div className="reply-label">
            <MessageSquareText size={16} /> Reply
          </div>
          <textarea
            ref={input}
            value={draft}
            maxLength={3000}
            placeholder="Write a reply…"
            onChange={(e) => write(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                (e.ctrlKey || e.metaKey) &&
                draft.trim() &&
                !busy
              )
                send();
            }}
          />
          <div className="tools">
            <div className="popup-wrap">
              <button
                aria-label="Saved replies"
                onClick={() => toggle("templates")}
              >
                <Zap />
              </button>
              {menu === "templates" && (
                <div className="popup up">
                  {[
                    "Thanks for getting in touch!",
                    "Let me look into that for you.",
                    "Is there anything else I can help with?",
                  ].map((t) => (
                    <button key={t} onClick={() => insert(t)}>
                      {t}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="popup-wrap">
              <button aria-label="Emoji" onClick={() => toggle("emoji")}>
                <Smile />
              </button>
              {menu === "emoji" && (
                <div className="popup up emoji">
                  {"😊 🙌 👋 💜 👍".split(" ").map((e) => (
                    <button key={e} onClick={() => insert(e)}>
                      {e}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <span className="divider" />
            <button className="ai" onClick={ask} disabled={busy}>
              <Sparkles />
              Draft with AI
            </button>
            <button
              className="primary send"
              onClick={send}
              disabled={!draft.trim() || busy}
            >
              Send
              <Send size={15} />
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
