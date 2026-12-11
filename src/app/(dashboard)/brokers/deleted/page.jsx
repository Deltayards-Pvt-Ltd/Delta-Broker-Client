"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RotateCcw, Trash2 } from "lucide-react";
import {
  deleteBrokerPermanently,
  fetchDeletedBrokers,
  restoreBroker,
} from "@/lib/brokerApi";
import styles from "../brokers.module.css";

function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatPhone(phone) {
  if (!phone) return "—";
  const digits = String(phone).replace(/\D/g, "");
  const local = digits.length > 10 ? digits.slice(-10) : digits;
  if (local.length === 10) {
    return `+91 ${local.slice(0, 5)} ${local.slice(5)}`;
  }
  return `+91 ${phone}`;
}

export default function DeletedBrokersPage() {
  const [brokers, setBrokers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchDeletedBrokers();
      setBrokers(data.brokers || []);
    } catch (err) {
      setError(err.message || "Failed to load bin");
      setBrokers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onRestore = async (broker) => {
    if (busyId) return;
    const ok = window.confirm(
      `Restore ${broker.name || "this broker"}? They will be able to log in again.`
    );
    if (!ok) return;
    setBusyId(broker._id);
    setError("");
    try {
      await restoreBroker(broker._id);
      setBrokers((rows) => rows.filter((row) => row._id !== broker._id));
    } catch (err) {
      setError(err.message || "Restore failed");
    } finally {
      setBusyId(null);
    }
  };

  const onPermanent = async (broker) => {
    if (busyId) return;
    const ok = window.confirm(
      `Permanently delete ${broker.name || "this broker"}? This removes their profile, devices, and notifications. This cannot be undone.`
    );
    if (!ok) return;
    setBusyId(broker._id);
    setError("");
    try {
      await deleteBrokerPermanently(broker._id);
      setBrokers((rows) => rows.filter((row) => row._id !== broker._id));
    } catch (err) {
      setError(err.message || "Delete failed");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Brokers</p>
          <h1 className={styles.title}>Bin</h1>
          <p className={styles.muted}>
            Accounts deleted by a broker or a super admin. Restore puts them
            back as approved. Delete forever removes the record.
          </p>
        </div>
      </header>

      {error ? <p className={styles.error}>{error}</p> : null}
      {loading ? <p className={styles.muted}>Loading…</p> : null}

      {!loading && !error && brokers.length === 0 ? (
        <div className={styles.empty}>The bin is empty.</div>
      ) : null}

      {!loading && brokers.length > 0 ? (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Partner</th>
                <th>Phone</th>
                <th>Deleted by</th>
                <th>Deleted on</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {brokers.map((broker) => {
                const firm =
                  broker.partnerType === "company"
                    ? broker.firmName || "Company"
                    : "Individual";
                const busy = busyId === broker._id;
                return (
                  <tr key={broker._id}>
                    <td>
                      <div className={styles.partnerCell}>
                        <Link
                          href={`/brokers/${broker._id}`}
                          className={styles.nameLink}
                        >
                          {broker.name}
                        </Link>
                        <span className={styles.subCell}>{firm}</span>
                        {broker.email ? (
                          <span className={styles.subCell}>{broker.email}</span>
                        ) : null}
                      </div>
                    </td>
                    <td>{formatPhone(broker.phone)}</td>
                    <td>
                      {broker.deletedBy === "self" ? "Broker" : "Super admin"}
                    </td>
                    <td>{formatDate(broker.deletedAt)}</td>
                    <td>
                      <div className={styles.rowActions}>
                        <button
                          type="button"
                          className={styles.editBtn}
                          disabled={busy}
                          onClick={() => onRestore(broker)}
                        >
                          <RotateCcw size={14} strokeWidth={1.75} />
                          {busy ? "…" : "Restore"}
                        </button>
                        <button
                          type="button"
                          className={styles.deleteBtn}
                          disabled={busy}
                          onClick={() => onPermanent(broker)}
                        >
                          <Trash2 size={14} strokeWidth={2} />
                          Delete forever
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
