"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Trash2, Users } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { isSuperAdminRole } from "@/lib/roles";
import { fetchBrokers } from "@/lib/brokerApi";
import {
  createCategory,
  deleteCategory,
  fetchCategories,
  updateCategory,
  updateCategoryMembers,
} from "@/lib/categoryApi";
import Pagination from "@/app/component/Pagination";
import styles from "./categories.module.css";

const PAGE_LIMIT = 100;

function emptyForm() {
  return { name: "", description: "" };
}

function inCategory(broker, categoryId) {
  const id = String(categoryId);
  return (broker?.categories || []).some(
    (c) => String(typeof c === "object" && c !== null ? c._id : c) === id
  );
}

function withCategory(broker, category, add) {
  const id = String(category._id);
  const current = (broker.categories || []).map((c) =>
    typeof c === "object" && c !== null ? c : { _id: c }
  );
  const next = add
    ? [...current.filter((c) => String(c._id) !== id), { _id: category._id, name: category.name }]
    : current.filter((c) => String(c._id) !== id);
  return { ...broker, categories: next };
}

function CategoriesPageInner() {
  const { user } = useAuth();
  const canManage = isSuperAdminRole(user?.role);

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [modal, setModal] = useState(null); // create | edit | members
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [busy, setBusy] = useState(false);

  const [brokers, setBrokers] = useState([]);
  const [memberSearch, setMemberSearch] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [listBusy, setListBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchCategories();
      setCategories(data.categories || []);
    } catch (err) {
      setError(err.message || "Failed to load categories");
      setCategories([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(memberSearch.trim()), 280);
    return () => clearTimeout(t);
  }, [memberSearch]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQ]);

  useEffect(() => {
    if (modal !== "members" || !selected) return;
    let cancelled = false;
    (async () => {
      setListBusy(true);
      setError("");
      try {
        const data = await fetchBrokers({
          status: "all",
          page,
          limit: PAGE_LIMIT,
          q: debouncedQ || undefined,
        });
        if (cancelled) return;
        setBrokers(data.brokers || []);
        setTotal(data.count ?? 0);
        setTotalPages(data.totalPages ?? 1);
      } catch (err) {
        if (cancelled) return;
        setError(err.message || "Failed to load brokers");
        setBrokers([]);
        setTotal(0);
        setTotalPages(1);
      } finally {
        if (!cancelled) setListBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [modal, selected, page, debouncedQ]);

  const pageCheckedCount = useMemo(() => {
    if (!selected) return 0;
    return brokers.filter((b) => inCategory(b, selected._id)).length;
  }, [brokers, selected]);

  const allOnPageChecked =
    brokers.length > 0 && pageCheckedCount === brokers.length;

  const openCreate = () => {
    setOk("");
    setError("");
    setSelected(null);
    setForm(emptyForm());
    setModal("create");
  };

  const openEdit = (cat) => {
    setOk("");
    setError("");
    setSelected(cat);
    setForm({
      name: cat.name || "",
      description: cat.description || "",
    });
    setModal("edit");
  };

  const openMembers = (cat) => {
    setOk("");
    setError("");
    setSelected(cat);
    setMemberSearch("");
    setDebouncedQ("");
    setPage(1);
    setBrokers([]);
    setModal("members");
  };

  const closeModal = () => {
    if (busy) return;
    setModal(null);
    setSelected(null);
  };

  const applyMemberCount = (category) => {
    const count = category?.brokerCount ?? 0;
    setSelected((prev) =>
      prev ? { ...prev, brokerCount: count } : prev
    );
    setCategories((rows) =>
      rows.map((row) =>
        String(row._id) === String(category?._id || selected?._id)
          ? { ...row, brokerCount: count }
          : row
      )
    );
  };

  const onCreate = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.name.trim()) return setError("Name is required");
    setBusy(true);
    try {
      await createCategory({
        name: form.name.trim(),
        description: form.description.trim(),
      });
      setOk("Category created");
      setModal(null);
      await load();
    } catch (err) {
      setError(err.message || "Create failed");
    } finally {
      setBusy(false);
    }
  };

  const onEdit = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setError("");
    if (!form.name.trim()) return setError("Name is required");
    setBusy(true);
    try {
      await updateCategory(selected._id, {
        name: form.name.trim(),
        description: form.description.trim(),
      });
      setOk("Category updated");
      setModal(null);
      await load();
    } catch (err) {
      setError(err.message || "Update failed");
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (cat) => {
    if (
      !confirm(
        `Delete category "${cat.name}"? Brokers stay — they just leave this group.`
      )
    ) {
      return;
    }
    setError("");
    try {
      await deleteCategory(cat._id);
      setOk("Category deleted");
      await load();
    } catch (err) {
      setError(err.message || "Delete failed");
    }
  };

  const toggleMember = async (broker) => {
    if (!selected || busy) return;
    const id = String(broker._id);
    const removing = inCategory(broker, selected._id);
    setBusy(true);
    setError("");
    try {
      const data = await updateCategoryMembers(selected._id, {
        brokerIds: [id],
        action: removing ? "remove" : "add",
      });
      setBrokers((rows) =>
        rows.map((row) =>
          String(row._id) === id
            ? withCategory(row, selected, !removing)
            : row
        )
      );
      applyMemberCount(data.category);
    } catch (err) {
      setError(err.message || "Could not update members");
    } finally {
      setBusy(false);
    }
  };

  const togglePage = async () => {
    if (!selected || busy || brokers.length === 0) return;
    const action = allOnPageChecked ? "remove" : "add";
    const brokerIds = brokers
      .filter((b) => inCategory(b, selected._id) === allOnPageChecked)
      .map((b) => String(b._id));
    if (!brokerIds.length) return;

    setBusy(true);
    setError("");
    try {
      const data = await updateCategoryMembers(selected._id, {
        brokerIds,
        action,
      });
      const idSet = new Set(brokerIds);
      setBrokers((rows) =>
        rows.map((row) =>
          idSet.has(String(row._id))
            ? withCategory(row, selected, action === "add")
            : row
        )
      );
      applyMemberCount(data.category);
    } catch (err) {
      setError(err.message || "Could not update members");
    } finally {
      setBusy(false);
    }
  };

  if (!canManage) {
    return (
      <div className={styles.page}>
        <p className={styles.error}>Super admin only.</p>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Brokers</p>
          <h1 className={styles.title}>Categories</h1>
          <p className={styles.copy}>
            Group partners for targeted broadcasts. Assign members here or from
            broker edit.
          </p>
        </div>
        <button type="button" className={styles.primaryBtn} onClick={openCreate}>
          <Plus size={18} strokeWidth={2.25} />
          New category
        </button>
      </header>

      {error && !modal ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      {ok && !modal ? <p className={styles.ok}>{ok}</p> : null}

      {loading ? (
        <p className={styles.muted}>Loading…</p>
      ) : categories.length === 0 ? (
        <div className={styles.empty}>No categories yet. Create one to start grouping brokers.</div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Description</th>
                <th>Members</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {categories.map((cat) => (
                <tr key={cat._id}>
                  <td className={styles.nameCell}>{cat.name}</td>
                  <td className={styles.muted}>
                    {cat.description || "—"}
                  </td>
                  <td>
                    <span className={styles.badge}>{cat.brokerCount ?? 0}</span>
                  </td>
                  <td>
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={styles.editBtn}
                        onClick={() => openMembers(cat)}
                      >
                        <Users size={14} />
                        Members
                      </button>
                      <button
                        type="button"
                        className={styles.editBtn}
                        onClick={() => openEdit(cat)}
                      >
                        <Pencil size={14} />
                        Edit
                      </button>
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        onClick={() => onDelete(cat)}
                      >
                        <Trash2 size={14} />
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modal === "create" || modal === "edit" ? (
        <div className={styles.overlay} role="presentation">
          <button
            type="button"
            className={styles.backdrop}
            aria-label="Close"
            onClick={closeModal}
          />
          <div className={styles.modal} role="dialog" aria-modal="true">
            <h2 className={styles.modalTitle}>
              {modal === "create" ? "New category" : "Edit category"}
            </h2>
            <form
              className={styles.form}
              onSubmit={modal === "create" ? onCreate : onEdit}
            >
              <label>
                Name
                <input
                  value={form.name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                  placeholder="e.g. Pune CP Meet"
                  disabled={busy}
                  autoFocus
                />
              </label>
              <label>
                Description
                <input
                  value={form.description}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, description: e.target.value }))
                  }
                  placeholder="Optional"
                  disabled={busy}
                />
              </label>
              {error && modal !== "members" ? (
                <p className={styles.error}>{error}</p>
              ) : null}
              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={styles.ghostBtn}
                  onClick={closeModal}
                  disabled={busy}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={styles.primaryBtn}
                  disabled={busy}
                >
                  {busy ? "Saving…" : modal === "create" ? "Create" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {modal === "members" && selected ? (
        <div className={styles.overlay} role="presentation">
          <button
            type="button"
            className={styles.backdrop}
            aria-label="Close"
            onClick={closeModal}
          />
          <div
            className={`${styles.modal} ${styles.membersModal}`}
            role="dialog"
            aria-modal="true"
          >
            <h2 className={styles.modalTitle}>{selected.name} · members</h2>
            <p className={styles.hint}>
              {selected.brokerCount ?? 0} in this category. Tick to add, untick
              to remove. Select all applies to this page only.
            </p>

            <label className={styles.searchLabel}>
              Search brokers
              <input
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Name, phone, email…"
                disabled={busy}
                autoFocus
              />
            </label>

            {listBusy ? (
              <p className={styles.muted}>Loading…</p>
            ) : brokers.length === 0 ? (
              <p className={styles.muted}>
                {debouncedQ ? "No matches" : "No brokers found."}
              </p>
            ) : (
              <>
                <label className={styles.selectAll}>
                  <input
                    type="checkbox"
                    checked={allOnPageChecked}
                    disabled={busy}
                    onChange={togglePage}
                  />
                  <span>
                    Select all on this page ({pageCheckedCount}/{brokers.length})
                  </span>
                </label>

                <ul className={styles.pickList}>
                  {brokers.map((broker) => {
                    const id = String(broker._id);
                    const checked = inCategory(broker, selected._id);
                    return (
                      <li key={id}>
                        <label className={styles.pickRow}>
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={busy}
                            onChange={() => toggleMember(broker)}
                          />
                          <span>
                            <strong>{broker.name}</strong>
                            <span className={styles.pickMeta}>
                              {broker.phone}
                              {broker.firmName ? ` · ${broker.firmName}` : ""}
                            </span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>

                <Pagination
                  page={page}
                  totalPages={totalPages}
                  total={total}
                  limit={PAGE_LIMIT}
                  disabled={busy || listBusy}
                  onPageChange={setPage}
                />
              </>
            )}

            {error && modal === "members" ? (
              <p className={styles.error}>{error}</p>
            ) : null}

            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.ghostBtn}
                onClick={closeModal}
                disabled={busy}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function CategoriesPage() {
  return (
    <Suspense fallback={<p className={styles.muted}>Loading…</p>}>
      <CategoriesPageInner />
    </Suspense>
  );
}
