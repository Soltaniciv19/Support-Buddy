import { Check } from "lucide-react";
import {
  date,
  money,
  type Ticket,
  type Order,
  type Refund,
  type Workspace,
} from "./api";
import { Avatar, Sources } from "./shared";

type Props = {
  ticket: Ticket;
  order: Order;
  review: Refund;
  data: Workspace;
  busy: boolean;
  decide: (status: "Approved" | "Declined") => void;
};
export default function RefundPanel({
  ticket,
  order,
  review,
  data,
  busy,
  decide,
}: Props) {
  const id = ticket.id;
  return (
    <>
      <div className="person">
        <Avatar id={id} size={40} />
        <div>
          <b>{ticket.name}</b>
          <small>Order #{order.id}</small>
        </div>
        <span className={"badge " + review.status}>
          {review.status === "Pending" ? "Pending review" : review.status}
        </span>
      </div>
      <div className="refund-item">
        {id === 1 && <img src="/images/headphones.jpg" alt="" />}
        <div>
          <b>{order.product}</b>
          <small>Full refund · Original payment method</small>
        </div>
        <strong>{money(order.cents)}</strong>
      </div>
      <h4>Reason for refund</h4>
      <p>{review.reason}</p>
      <h4>Applicable policy</h4>
      <Sources docs={data.policies.slice(0, 2)} />
      {review.decided ? (
        <p>
          {review.reviewer} · {date(review.decided)}
        </p>
      ) : data.role === "Operator" ? (
        <p>A reviewer must decide this request.</p>
      ) : (
        <div className="actions">
          <button
            className="secondary"
            disabled={busy}
            onClick={() => decide("Declined")}
          >
            Decline
          </button>
          <button
            className="primary"
            disabled={busy}
            onClick={() => decide("Approved")}
          >
            <Check />
            Approve {money(order.cents)}
          </button>
        </div>
      )}
    </>
  );
}
