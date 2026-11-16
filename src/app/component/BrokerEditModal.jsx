"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { updateBroker, fetchBrokerLeadCount } from "@/lib/brokerApi";
import { fetchCategories } from "@/lib/categoryApi";
import styles from "./BrokerEditModal.module.css";

const EMPTY = {
  name: "",
  email: "",
  phone: "",
  maharera: "",
  panNumber: "",
  partnerType: "individual",
  firmName: "",
  categoryIds: [],
};

const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const COMPANY_PAN_4TH = "CFHATBLJG";

function categoryIdsFromBroker(broker) {
  return (broker?.categories || [])
    .map((c) => (typeof c === "object" && c !== null ? String(c._id) : String(c)))
    .filter(Boolean);
}

function compactDcpId(value) {
  return String(value || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

function isValidPan(raw, partnerType) {
  const value = String(raw || "")
    .replace(/\s+/g, "")
    .toUpperCase();
  if (!PAN_RE.test(value)) return false;
  const fourth = value[3];
  if (partnerType === "company") return COMPANY_PAN_4TH.includes(fourth);
  return fourth === "P";
}

export default function BrokerEditModal({ broker, open, onClose, onSaved }) {
  const [form, setForm] = useState(EMPTY);
  const [categories, setCategories] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [leadsCount, setLeadsCount] = useState(null);

  useEffect(() => {
    if (!open || !broker) return;
    setError("");
    setForm({
      name: broker.name || "",
      email: broker.email || "",
      phone: broker.phone || "",
      maharera: broker.maharera || "",
      panNumber: broker.panNumber || "",
      partnerType: broker.partnerType === "company" ? "company" : "individual",
      firmName: broker.firmName || "",
      categoryIds: categoryIdsFromBroker(broker),
    });

    fetchCategories()
      .then((data) => setCategories(data.categories || []))
      .catch(() => setCategories([]));

    setLeadsCount(null);
    fetchBrokerLeadCount(broker._id)
      .then((d) => setLeadsCount(d.leadsCount ?? 0))
      .catch(() => setLeadsCount(null));
  }, [open, broker]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape" && !saving) onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, saving, onClose]);

  if (!open || !broker) return null;

  const dcpId = compactDcpId(broker.membershipId);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const toggleCategory = (id) => {
    setForm((prev) => {
      const has = prev.categoryIds.includes(id);
      return {
        ...prev,
        categoryIds: has
          ? prev.categoryIds.filter((x) => x !== id)
          : [...prev.categoryIds, id],
      };
    });
  };

  const isCompany = form.partnerType === "company";

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!form.name.trim() || !form.email.trim() || !form.phone.trim()) {
      setError("Name, email and phone are required.");
      return;
    }
    if (isCompany && !form.firmName.trim()) {
      setError("Firm name is required for company partners.");
      return;
    }

    const panTrimmed = form.panNumber.replace(/\s+/g, "").toUpperCase();
    if (panTrimmed && !isValidPan(panTrimmed, form.partnerType)) {
      setError(
        isCompany
          ? "Enter a valid company PAN (4th letter C, F, etc.)."
          : "Enter a valid individual PAN (4th letter P)."
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        maharera: form.maharera.trim(),
        partnerType: form.partnerType,
        firmName: isCompany ? form.firmName.trim() : "",
        categories: form.categoryIds,
      };
      if (panTrimmed) payload.panNumber = panTrimmed;

      const data = await updateBroker(broker._id, payload);
      onSaved?.(data.broker);
      onClose?.();
    } catch (err) {
      setError(err.message || "Update failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.overlay} role="presentation" onClick={onClose}>
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="broker-edit-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className={styles.head}>
          <div>
            <p className={styles.eyebrow}>Edit partner</p>
            <h2 id="broker-edit-title" className={styles.title}>
              {broker.name || "Broker"}
            </h2>
            {dcpId ? <p className={styles.meta}>{dcpId}</p> : null}
            <Link
              href={`/brokers/${broker._id}/leads`}
              className={styles.leadsMeta}
              onClick={onClose}
            >
              Leads{" "}
              <strong>
                {leadsCount == null ? "…" : leadsCount}
              </strong>
            </Link>
          </div>
          <button
            type="button"
            className={styles.close}
            onClick={onClose}
            disabled={saving}
            aria-label="Close"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </header>

        <form className={styles.form} onSubmit={onSubmit}>
          <div className={styles.grid2}>
            <label className={styles.field}>
              <span>Type</span>
              <select
                value={form.partnerType}
                onChange={(e) => setField("partnerType", e.target.value)}
                disabled={saving}
              >
                <option value="individual">Individual</option>
                <option value="company">Company</option>
              </select>
            </label>
            <label className={styles.field}>
              <span>Full name</span>
              <input
                value={form.name}
                onChange={(e) => setField("name", e.target.value)}
                disabled={saving}
                required
              />
            </label>
          </div>

          {isCompany ? (
            <label className={styles.field}>
              <span>Firm name</span>
              <input
                value={form.firmName}
                onChange={(e) => setField("firmName", e.target.value)}
                disabled={saving}
                placeholder="Registered firm name"
                required
              />
            </label>
          ) : null}

          <div className={styles.grid2}>
            <label className={styles.field}>
              <span>Email</span>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setField("email", e.target.value)}
                disabled={saving}
                required
              />
            </label>
            <label className={styles.field}>
              <span>Phone</span>
              <input
                value={form.phone}
                onChange={(e) => setField("phone", e.target.value)}
                disabled={saving}
                required
              />
            </label>
          </div>

          <div className={styles.grid2}>
            <label className={styles.field}>
              <span>{isCompany ? "Company PAN" : "PAN"}</span>
              <input
                value={form.panNumber}
                onChange={(e) =>
                  setField(
                    "panNumber",
                    e.target.value.replace(/\s+/g, "").toUpperCase().slice(0, 10)
                  )
                }
                disabled={saving}
                placeholder={isCompany ? "ABCCD1234F" : "ABCPD1234F"}
                maxLength={10}
                autoComplete="off"
              />
            </label>
            <label className={styles.field}>
              <span>RERA / MahaRERA</span>
              <input
                value={form.maharera}
                onChange={(e) => setField("maharera", e.target.value)}
                disabled={saving}
              />
            </label>
          </div>

          <fieldset className={styles.categories}>
            <legend>
              <span>Categories</span>
            </legend>
            {categories.length === 0 ? (
              <p className={styles.hint}>
                No categories yet. Create them under Brokers → Categories.
              </p>
            ) : (
              <div className={styles.chips} role="group" aria-label="Categories">
                {categories.map((cat) => {
                  const id = String(cat._id);
                  const active = form.categoryIds.includes(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`${styles.chip} ${
                        active ? styles.chipActive : ""
                      }`}
                      onClick={() => toggleCategory(id)}
                      disabled={saving}
                      aria-pressed={active}
                    >
                      {cat.name}
                    </button>
                  );
                })}
              </div>
            )}
          </fieldset>

          {error ? (
            <p className={styles.error} role="alert">
              {error}
            </p>
          ) : null}

          <div className={styles.actions}>
            <button
              type="button"
              className={styles.cancel}
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </button>
            <button type="submit" className={styles.save} disabled={saving}>
              {saving ? "Saving…" : "Save changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
