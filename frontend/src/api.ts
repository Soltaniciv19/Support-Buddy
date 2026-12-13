export type Ticket = {
  id: number;
  order_id: number;
  name: string;
  topic: string;
  preview: string;
  updated: number;
  closed: boolean;
  unread: boolean;
  starred: boolean;
};
export type Order = {
  id: number;
  ticket: number;
  product: string;
  cents: number;
  address: string;
  status: string;
  delivered: number | null;
};
export type Refund = {
  order_id: number;
  reason: string;
  status: string;
  created: number;
  decided: number | null;
  reviewer: string | null;
};
export type Policy = { title: string; body: string };
export type Run = {
  id: number;
  ticket: number;
  question: string;
  reply: string;
  model: string;
  created: number;
  cost: number | null;
  tokens: number;
  duration: number;
  sources: Policy[];
  failed: boolean;
  steps: { name: string; ok: boolean; ms: number }[];
};
export type History = {
  runs: Run[];
  total: number;
  cost: number;
  tokens: number;
};
export type Workspace = {
  tickets: Ticket[];
  refunds: { order: Order; refund: Refund }[];
  policies: Policy[];
  role: string;
  live: boolean;
};
export type Thread = {
  messages: {
    id: number;
    author: string;
    created: number;
    body: string;
    photo: boolean;
  }[];
  order: Order;
  refund: Refund | null;
  runs: Run[];
};
export type CustomerThread = Pick<Thread, "messages"> & {
  name: string;
  closed: boolean;
  order: Omit<Order, "ticket" | "delivered">;
  refund: string | null;
};
export type ChatChoice = Pick<Ticket, "id" | "name" | "order_id">;
export type DemoChats = {
  tickets: ChatChoice[];
  profiles: (Pick<Ticket, "id" | "name" | "topic"> &
    Pick<Order, "product" | "status">)[];
};
export function api<T>(
  path: string,
  data?: object,
  method = data ? "POST" : "GET",
) {
  const key = sessionStorage.getItem("key");
  return request<T>(
    path,
    data,
    method,
    key ? { Authorization: "Bearer " + key } : {},
  );
}

export function customerApi<T>(path: string, data?: object) {
  const token = location.hash.slice(1);
  return request<T>(
    path,
    data,
    data ? "POST" : "GET",
    token ? { "X-Chat-Token": token } : {},
  );
}

export class AccessDenied extends Error {}

async function request<T>(
  path: string,
  data: object | undefined,
  method: string,
  headers: Record<string, string>,
): Promise<T> {
  const response = await fetch("/api" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(data),
  });
  if (response.status === 401) throw new Error("Unauthorized");
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    if (response.status === 403) throw new AccessDenied(error.detail);
    throw new Error(
      typeof error.detail === "string"
        ? error.detail
        : "Couldn’t complete the request. Check your input and try again.",
    );
  }
  return response.json();
}
export function money(cents: number) {
  return "$" + (cents / 100).toFixed(2);
}
export function age(timestamp: number) {
  const value = Math.max(0, Math.floor((Date.now() / 1000 - timestamp) / 60));
  if (!value) return "Now";
  if (value < 60) return value + "m";
  if (value < 1440) return Math.floor(value / 60) + "h";
  return Math.floor(value / 1440) + "d";
}
export function clock(value: number) {
  return new Date(value * 1000).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}
export function date(value: number) {
  return new Date(value * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
