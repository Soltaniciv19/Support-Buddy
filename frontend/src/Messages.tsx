import { useEffect, useRef, useState } from "react";
import { CheckCheck } from "lucide-react";
import { clock, date, type Thread } from "./api";
import { Avatar, Modal } from "./shared";

type Props = {
  messages: Thread["messages"];
  ticketId: number;
  customer?: boolean;
};

export default function Messages({
  messages,
  ticketId,
  customer = false,
}: Props) {
  const [photo, setPhoto] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const latest = messages.at(-1)?.id;
  useEffect(() => {
    const el = scroll.current!;
    const observer = new ResizeObserver(() => {
      el.scrollTop = el.scrollHeight;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [latest]);
  return (
    <>
      <div
        className="messages scroll"
        role="log"
        aria-label="Conversation"
        ref={scroll}
      >
        {messages.map((m, i) => {
          const own = m.author === (customer ? "customer" : "operator");
          const day = date(m.created);
          return (
            <div key={m.id}>
              {(!i || day !== date(messages[i - 1].created)) && (
                <div className="date">
                  {day === date(Date.now() / 1000) ? "Today" : day}
                </div>
              )}
              {m.author === "system" ? (
                <div className="date">{m.body}</div>
              ) : (
                <div className={"message " + (own ? "own" : "")}>
                  {(!customer || !own) && (
                    <Avatar
                      id={m.author === "operator" ? 0 : ticketId}
                      size={30}
                    />
                  )}
                  <div className="content">
                    <div className="bubble">
                      {m.body}
                      {m.photo && (
                        <button
                          className="photo"
                          onClick={() => setPhoto(true)}
                        >
                          <img
                            src="/images/headphones.jpg"
                            alt="View attached headphones"
                          />
                        </button>
                      )}
                    </div>
                    <div className="time">
                      {clock(m.created)}
                      {own && <CheckCheck size={15} />}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {photo && (
        <Modal title="Customer attachment" close={() => setPhoto(false)} wide>
          <img
            className="preview"
            src="/images/headphones.jpg"
            alt="Headphones"
          />
        </Modal>
      )}
    </>
  );
}
