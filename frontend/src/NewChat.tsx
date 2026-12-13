import { useState } from "react";
import { Send } from "lucide-react";
import { customerApi, type ChatChoice, type DemoChats } from "./api";
import { Modal } from "./shared";

type Props = {
  profiles: DemoChats["profiles"];
  close: () => void;
  created: (ticket: ChatChoice) => void;
};

export default function NewChat({ profiles, close, created }: Props) {
  const [profile, setProfile] = useState(profiles[0]);
  const [topic, setTopic] = useState(profile.topic);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function start() {
    if (!body.trim() || busy) return;
    setBusy(true);
    try {
      created(
        await customerApi<ChatChoice>("/demo/chats", {
          profile: profile.id,
          topic,
          body,
        }),
      );
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal
      title="New chat"
      close={() => {
        if (!busy) close();
      }}
    >
      <form
        className="new-chat"
        onSubmit={(e) => {
          e.preventDefault();
          void start();
        }}
      >
        <p>Start a conversation with a fresh copy of a sample order.</p>
        <label>
          Sample customer
          <select
            autoFocus
            value={profile.id}
            onChange={(e) => {
              const next = profiles[Number(e.target.value) - 1];
              setProfile(next);
              setTopic(next.topic);
            }}
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <p className="sample-status">
          {profile.product} · {profile.status}
        </p>
        <label>
          Topic
          <select value={topic} onChange={(e) => setTopic(e.target.value)}>
            {[...new Set(profiles.map((p) => p.topic))].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          Message
          <textarea
            required
            maxLength={3000}
            placeholder="How can we help?"
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={busy || !body.trim()}>
            {busy ? "Sending…" : "Start chat"} <Send />
          </button>
        </div>
      </form>
    </Modal>
  );
}
