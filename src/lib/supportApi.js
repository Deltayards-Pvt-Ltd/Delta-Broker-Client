import { API_URL, getToken } from "@/lib/auth";

export const SUPPORT_TYPES = [
  { id: "account_login", label: "Account / Login" },
  { id: "membership", label: "Membership" },
  { id: "projects_offers", label: "Projects / Offers" },
  { id: "leads_visits", label: "Leads / Visits" },
  { id: "app_bug", label: "App Bug" },
  { id: "other", label: "Other" },
];

export const SUPPORT_STATUSES = [
  { id: "", label: "All statuses" },
  { id: "open", label: "Open" },
  { id: "in_progress", label: "In progress" },
  { id: "resolved", label: "Resolved" },
];

export const SUPPORT_DATE_PRESETS = [
  { id: "all", label: "All time" },
  { id: "today", label: "Today" },
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "custom", label: "Custom range" },
];

function authHeaders() {
  const token = getToken();
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function parse(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Request failed");
  return data;
}

function qs(params = {}) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v == null || v === "") return;
    sp.set(k, String(v));
  });
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export function toIsoDay(d) {
  const date = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(date.getTime())) return "";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function rangeForPreset(preset) {
  const now = new Date();
  const today = toIsoDay(now);
  if (preset === "today") return { from: today, to: today };
  if (preset === "week") {
    const from = new Date(now);
    from.setDate(from.getDate() - 6);
    return { from: toIsoDay(from), to: today };
  }
  if (preset === "month") {
    const from = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: toIsoDay(from), to: today };
  }
  return { from: "", to: "" };
}

export function statusColor(status) {
  if (status === "resolved") return "#0F766E";
  if (status === "in_progress") return "#B47814";
  return "#2563EB";
}

export function statusLabel(status) {
  return (
    SUPPORT_STATUSES.find((s) => s.id === status)?.label || status || "—"
  );
}

/** Broker history */
export async function fetchMySupportTickets(params = {}) {
  const res = await fetch(`${API_URL}/api/support/mine${qs(params)}`, {
    headers: authHeaders(),
  });
  return parse(res);
}

/** Staff queue */
export async function fetchSupportTickets(params = {}) {
  const res = await fetch(`${API_URL}/api/support${qs(params)}`, {
    headers: authHeaders(),
  });
  return parse(res);
}

export async function fetchSupportTicket(id) {
  const res = await fetch(`${API_URL}/api/support/${id}`, {
    headers: authHeaders(),
  });
  return parse(res);
}

export async function createSupportTicket(payload) {
  const res = await fetch(`${API_URL}/api/support`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  return parse(res);
}

export async function replySupportAsBroker(id, payload) {
  const res = await fetch(`${API_URL}/api/support/${id}/reply`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  return parse(res);
}

export async function replySupportAsAdmin(id, payload) {
  const res = await fetch(`${API_URL}/api/support/${id}/admin-reply`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  return parse(res);
}
