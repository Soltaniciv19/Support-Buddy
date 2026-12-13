import { useState } from "react";
import { ArrowUpRight, ChevronDown, Search, Star, X } from "lucide-react";
import { age, type Ticket } from "./api";
import { Avatar } from "./shared";

type DropdownProps = {
  title: string;
  value: string;
  choose: (value: string) => void;
  options: string[];
  count?: number;
};
function Dropdown({ title, value, choose, options, count }: DropdownProps) {
  return (
    <label>
      {value}
      {count !== undefined && <span>{count}</span>}
      <ChevronDown size={14} />
      <select
        aria-label={title}
        value={value}
        onChange={(e) => choose(e.target.value)}
      >
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}

type Props = {
  openCustomerChat: () => void;
  tickets: Ticket[];
  id: number;
  select: (ticket: Ticket) => void;
  filter: string;
  setFilter: (value: string) => void;
  search: string;
  setSearch: (value: string) => void;
};
export default function InboxList({
  openCustomerChat,
  tickets,
  id,
  select,
  filter,
  setFilter,
  search,
  setSearch,
}: Props) {
  const [sort, setSort] = useState("Newest");
  const [searching, setSearching] = useState(false);
  const filtered = tickets.filter((t) =>
    filter === "Starred"
      ? t.starred
      : filter === "Unread"
        ? t.unread
        : t.closed === (filter === "Closed"),
  );
  const visible = filtered.filter((t) =>
    [t.name, t.topic, t.preview, "#" + t.order_id]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  if (sort === "Oldest") visible.reverse();
  return (
    <section className="inbox">
      <header className="bar">
        {searching ? (
          <>
            <input
              autoFocus
              placeholder="Name, message or order #"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button
              aria-label="Clear search"
              onClick={() => {
                setSearching(false);
                setSearch("");
              }}
            >
              <X />
            </button>
          </>
        ) : (
          <>
            <h1>Inbox</h1>
            <button
              className="open-chat"
              onClick={openCustomerChat}
              title="Open customer chat in a new tab"
            >
              Customer chat <ArrowUpRight size={14} />
            </button>
            <button
              aria-label="Search conversations"
              onClick={() => setSearching(true)}
            >
              <Search />
            </button>
          </>
        )}
      </header>
      <div className="filters">
        <Dropdown
          title="Filter"
          value={filter}
          choose={setFilter}
          options={["Open", "Unread", "Starred", "Closed"]}
          count={filtered.length}
        />
        <Dropdown
          title="Sort"
          value={sort}
          choose={setSort}
          options={["Newest", "Oldest"]}
        />
      </div>
      <div className="list scroll">
        {visible.map((t) => (
          <button
            key={t.id}
            className={"ticket " + (id === t.id ? "chosen" : "")}
            onClick={() => select(t)}
          >
            <Avatar id={t.id} size={39} online={t.id === 1} />
            <span className="ticket-body">
              <span className="ticket-top">
                <b>{t.name}</b>
                {t.starred && (
                  <Star className="gold" fill="currentColor" size={13} />
                )}
                <small>{age(t.updated)}</small>
              </span>
              <span className="snippet">{t.preview}</span>
              <span className="tag-line">
                <span className={"tag " + t.topic.split(" ")[0]}>
                  {t.topic}
                </span>
                {t.id > 9 && <small>#{t.order_id}</small>}
                {t.unread && <i />}
              </span>
            </span>
          </button>
        ))}
        {!visible.length && <p className="empty">No matching conversations</p>}
      </div>
    </section>
  );
}
