import { useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  CircleX,
  Coins,
  Layers3,
} from "lucide-react";
import { api, clock, date, type History, type Ticket } from "./api";
import { Avatar } from "./shared";
export default function HistoryPanel({ tickets }: { tickets: Ticket[] }) {
  const [data, setData] = useState<History>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api<History>("/runs")
      .then(setData)
      .catch(() => setFailed(true));
  }, []);
  if (!data)
    return <p>{failed ? "Couldn’t load history." : "Loading history…"}</p>;
  return (
    <div className="history-body">
      <div className="stats">
        <div>
          <Activity />
          Total runs<b>{data.total}</b>
        </div>
        <div>
          <Layers3 />
          Tokens<b>{data.tokens.toLocaleString()}</b>
        </div>
        <div>
          <Coins />
          Reported cost<b>${data.cost.toFixed(4)}</b>
        </div>
      </div>
      <h4>Recent executions</h4>
      {data.runs.map((r, i) => (
        <details key={r.id} open={i === 0} className="execution">
          <summary>
            <Avatar id={r.ticket} size={32} />
            <div>
              <b>{tickets.find((t) => t.id === r.ticket)?.name}</b>
              <small>
                {date(r.created)} · {clock(r.created)}
              </small>
            </div>
            <span className={r.failed ? "error-text" : "success"}>
              {r.failed ? "Failed" : "Completed"}
            </span>
            <small>{r.duration} ms</small>
            <ChevronDown />
          </summary>
          <div className="trace">
            <p>{r.question}</p>
            {r.steps.map((s, j) => (
              <div key={j}>
                {s.ok ? <CheckCircle2 /> : <CircleX className="error-text" />}
                <code>{s.name}</code>
                <small>{s.ms} ms</small>
              </div>
            ))}
            <footer>
              {r.model} · {r.tokens} tokens ·{" "}
              {r.cost === null ? "Cost unavailable" : "$" + r.cost.toFixed(4)}
            </footer>
          </div>
        </details>
      ))}
    </div>
  );
}
