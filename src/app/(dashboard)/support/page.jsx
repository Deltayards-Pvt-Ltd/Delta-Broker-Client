"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { MessageCircle, Plus, Search } from "lucide-react";
import Pagination from "@/app/component/Pagination";
import { useAuth } from "@/context/AuthContext";
import { isBrokerRole, isStaffRole } from "@/lib/roles";
import {
  fetchMySupportTickets,
  fetchSupportTickets,
  rangeForPreset,
  statusColor,
  statusLabel,
  SUPPORT_DATE_PRESETS,
  SUPPORT_STATUSES,
} from "@/lib/supportApi";
import styles from "./support.module.css";

const PAGE_SIZE = 20;

export default function SupportPage() {
  const { user } = useAuth();
  const role = user?.role;
  const isBroker = isBrokerRole(role);
  const isStaff = isStaffRole(role);

  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [datePreset, setDatePreset] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    setPage(1);
  }, [status, datePreset, from, to, debouncedQ, limit]);

  const dateRange = useMemo(() => {
    if (datePreset === "custom") return { from, to };
    return rangeForPreset(datePreset);
  }, [datePreset, from, to]);

  const load = useCallback(async () => {
    if (!role) return;
    setLoading(true);
    setError("");
    try {
      const params = {
        page,
        limit,
        status: status || undefined,
        from: dateRange.from || undefined,
        to: dateRange.to || undefined,
        q: isStaff ? debouncedQ || undefined : undefined,
      };
      const data = isBroker
        ? await fetchMySupportTickets(params)
        : await fetchSupportTickets(params);
      setTickets(data.tickets || []);
      setTotal(data.total ?? 0);
      setPages(data.pages ?? 1);
    } catch (err) {
      setError(err.message || "Failed to load tickets");
      setTickets([]);
      setTotal(0);
      setPages(1);
    } finally {
      setLoading(false);
    }
  }, [
    role,
    isBroker,
    isStaff,
    page,
    limit,
    status,
    dateRange.from,
    dateRange.to,
    debouncedQ,
  ]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Help</p>
          <h1 className={styles.title}>Support</h1>
          <p className={styles.copy}>
            {isBroker
              ? "Raise tickets and track replies from Delta support."
              : "Tickets raised by brokers and channel partners."}
          </p>
        </div>
        <div className={styles.actions}>
          <button type="button" className={styles.secondaryBtn} onClick={load}>
            Refresh
          </button>
          {isBroker ? (
            <Link href="/support/new" className={styles.primaryBtn}>
              <Plus size={16} strokeWidth={2} />
              New ticket
            </Link>
          ) : null}
        </div>
      </header>

      <div className={styles.toolbar}>
        {isStaff ? (
          <label className={styles.search}>
            <Search size={16} strokeWidth={1.75} />
            <input
              type="search"
              placeholder="Search ticket # or subject…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
        ) : null}

        <select
          className={styles.filterSelect}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          {SUPPORT_STATUSES.map((s) => (
            <option key={s.id || "all"} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>

        <select
          className={styles.filterSelect}
          value={datePreset}
          onChange={(e) => {
            setDatePreset(e.target.value);
            if (e.target.value !== "custom") {
              setFrom("");
              setTo("");
            }
          }}
        >
          {SUPPORT_DATE_PRESETS.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>

        {datePreset === "custom" ? (
          <>
            <input
              type="date"
              className={styles.dateInput}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
            <input
              type="date"
              className={styles.dateInput}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </>
        ) : null}
      </div>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      {loading ? <p className={styles.muted}>Loading…</p> : null}

      {!loading && tickets.length === 0 ? (
        <div className={styles.empty}>
          <MessageCircle size={28} strokeWidth={1.5} />
          <p>No tickets match these filters.</p>
        </div>
      ) : null}

      {!loading && tickets.length > 0 ? (
        <>
          <div className={styles.list}>
            {tickets.map((t) => {
              const color = statusColor(t.status);
              return (
                <Link
                  key={t._id}
                  href={`/support/${t._id}`}
                  className={styles.card}
                >
                  <div className={styles.cardTop}>
                    <span className={styles.ticketNo}>
                      {t.ticketNumberDisplay || t.ticketNumber}
                    </span>
                    <span
                      className={styles.pill}
                      style={{
                        color,
                        background: `${color}22`,
                      }}
                    >
                      {statusLabel(t.status)}
                    </span>
                  </div>
                  <p className={styles.type}>{t.typeLabel || t.type}</p>
                  <p className={styles.subject}>{t.subject}</p>
                  <p className={styles.meta}>
                    {[
                      isStaff && t.broker?.name,
                      t.lastActivityAt
                        ? new Date(t.lastActivityAt).toLocaleString()
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </Link>
              );
            })}
          </div>
          <Pagination
            page={page}
            totalPages={pages}
            total={total}
            limit={limit}
            disabled={loading}
            onPageChange={setPage}
            onLimitChange={setLimit}
            limitOptions={[20, 40, 60]}
          />
        </>
      ) : null}
    </div>
  );
}
