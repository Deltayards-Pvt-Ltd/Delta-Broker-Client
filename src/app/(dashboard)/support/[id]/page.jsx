"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import ImageLightbox from "@/app/component/ImageLightbox";
import { useAuth } from "@/context/AuthContext";
import { isBrokerRole, isStaffRole } from "@/lib/roles";
import {
  fetchSupportTicket,
  replySupportAsAdmin,
  replySupportAsBroker,
  statusColor,
  statusLabel,
} from "@/lib/supportApi";
import { uploadSupportFilesToS3 } from "@/lib/s3Upload";
import styles from "../support.module.css";

const MAX_IMAGES = 5;
const MAX_BYTES = 2 * 1024 * 1024;

export default function SupportTicketDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const role = user?.role;
  const isBroker = isBrokerRole(role);
  const isStaff = isStaffRole(role);

  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reply, setReply] = useState("");
  const [status, setStatus] = useState("in_progress");
  const [files, setFiles] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [sending, setSending] = useState(false);
  const [lightbox, setLightbox] = useState({
    open: false,
    index: 0,
    images: [],
  });

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError("");
    try {
      const data = await fetchSupportTicket(id);
      setTicket(data.ticket || null);
      if (data.ticket?.status && data.ticket.status !== "resolved") {
        setStatus(data.ticket.status);
      }
    } catch (err) {
      setError(err.message || "Failed to load ticket");
      setTicket(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);

  const onPickFiles = (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = "";
    const next = [...files];
    for (const file of picked) {
      if (next.length >= MAX_IMAGES) break;
      if (!["image/jpeg", "image/png", "image/webp", "image/jpg"].includes(file.type)) {
        continue;
      }
      if (file.size > MAX_BYTES) continue;
      next.push(file);
    }
    setFiles(next);
  };

  const onSend = async (e) => {
    e.preventDefault();
    if (!reply.trim() || sending || !id) return;
    setSending(true);
    setError("");
    try {
      const uploaded = await uploadSupportFilesToS3(files, { ticketId: id });
      const payload = {
        body: reply.trim(),
        attachments: uploaded.map(({ key, mime, size }) => ({ key, mime, size })),
      };
      const data = isStaff
        ? await replySupportAsAdmin(id, { ...payload, status })
        : await replySupportAsBroker(id, payload);
      setTicket(data.ticket || null);
      setReply("");
      setFiles([]);
    } catch (err) {
      setError(err.message || "Failed to send reply");
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className={styles.page}>
        <p className={styles.muted}>Loading…</p>
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className={styles.page}>
        <p className={styles.error}>{error || "Ticket not found"}</p>
        <Link href="/support" className={styles.secondaryBtn}>
          Back to Support
        </Link>
      </div>
    );
  }

  const color = statusColor(ticket.status);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>
            <Link href="/support">Support</Link>
          </p>
          <h1 className={styles.title}>
            {ticket.ticketNumberDisplay || ticket.ticketNumber}
          </h1>
          <p className={styles.copy}>
            {ticket.typeLabel || ticket.type}
            {ticket.broker?.name ? ` · ${ticket.broker.name}` : ""}
          </p>
        </div>
        <span
          className={styles.pill}
          style={{ color, background: `${color}22` }}
        >
          {statusLabel(ticket.status)}
        </span>
      </header>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      <div className={styles.detailGrid}>
        <section className={styles.thread}>
          <h2 className={styles.ticketNo}>Conversation</h2>
          <p className={styles.meta}>{ticket.subject}</p>
          {(ticket.messages || []).map((m) => {
            const adminSide = m.from === "admin";
            return (
              <article
                key={m._id || `${m.from}-${m.createdAt}`}
                className={`${styles.bubble} ${adminSide ? styles.bubbleAdmin : ""}`}
              >
                <div className={styles.bubbleHead}>
                  <span className={styles.bubbleWho}>
                    {adminSide
                      ? "Delta Support"
                      : ticket.broker?.name || "Broker"}
                  </span>
                  <span className={styles.bubbleWhen}>
                    {adminSide ? "Admin" : "Broker"}
                    {m.createdAt
                      ? ` · ${new Date(m.createdAt).toLocaleString()}`
                      : ""}
                  </span>
                </div>
                <p className={styles.bubbleBody}>{m.body}</p>
                {m.attachments?.length ? (
                  <div className={styles.thumbs}>
                    {m.attachments.map((a, i) => {
                      if (!a.url) return null;
                      const lightboxImages = m.attachments
                        .filter((x) => x.url)
                        .map((x, idx) => ({
                          url: x.url,
                          title: `Attachment ${idx + 1}`,
                        }));
                      const startIndex = lightboxImages.findIndex(
                        (x) => x.url === a.url
                      );
                      return (
                        <button
                          key={a.key || i}
                          type="button"
                          className={styles.thumbBtn}
                          onClick={() =>
                            setLightbox({
                              open: true,
                              index: Math.max(0, startIndex),
                              images: lightboxImages,
                            })
                          }
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={a.url} alt="" className={styles.thumb} />
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </article>
            );
          })}
        </section>

        <section className={styles.panel}>
          <h2 className={styles.ticketNo}>
            {isStaff ? "Reply / resolve" : "Add a reply"}
          </h2>

          {isStaff ? (
            <div className={styles.statusRow}>
              {["open", "in_progress", "resolved"].map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`${styles.chip} ${status === s ? styles.chipActive : ""}`}
                  onClick={() => setStatus(s)}
                >
                  {statusLabel(s)}
                </button>
              ))}
            </div>
          ) : null}

          <form onSubmit={onSend} className={styles.field}>
            <textarea
              className={styles.textArea}
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder={
                isStaff
                  ? "Write your update or resolution…"
                  : "Add more detail or follow up…"
              }
              required
            />

            <div className={styles.fileRow}>
              <label className={styles.secondaryBtn}>
                Attach images
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  hidden
                  onChange={onPickFiles}
                />
              </label>
              {files.length ? (
                <button
                  type="button"
                  className={styles.ghostBtn}
                  onClick={() => setFiles([])}
                >
                  Clear
                </button>
              ) : null}
            </div>

            {previews.length ? (
              <div className={styles.thumbs}>
                {previews.map((src) => (
                  <img key={src} src={src} alt="" className={styles.thumb} />
                ))}
              </div>
            ) : null}

            <button
              type="submit"
              className={styles.primaryBtn}
              disabled={!reply.trim() || sending}
            >
              {sending
                ? "Sending…"
                : isStaff
                  ? "Send update"
                  : "Send reply"}
            </button>

            {isBroker && ticket.status === "resolved" ? (
              <p className={styles.hint}>
                Replying will reopen this ticket and notify support.
              </p>
            ) : null}
          </form>
        </section>
      </div>

      <ImageLightbox
        open={lightbox.open}
        images={lightbox.images}
        initialIndex={lightbox.index}
        onClose={() => setLightbox({ open: false, index: 0, images: [] })}
      />
    </div>
  );
}
