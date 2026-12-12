"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { isBrokerRole } from "@/lib/roles";
import { createSupportTicket, SUPPORT_TYPES } from "@/lib/supportApi";
import { uploadSupportFilesToS3 } from "@/lib/s3Upload";
import styles from "../support.module.css";

const MAX_IMAGES = 5;
const MAX_BYTES = 2 * 1024 * 1024;

export default function SupportCreatePage() {
  const { user } = useAuth();
  const router = useRouter();
  const isBroker = isBrokerRole(user?.role);

  const [type, setType] = useState(SUPPORT_TYPES[0].id);
  const [body, setBody] = useState("");
  const [files, setFiles] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user && !isBroker) router.replace("/support");
  }, [user, isBroker, router]);

  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);

  const canSubmit = useMemo(
    () => Boolean(type && body.trim()) && !submitting,
    [type, body, submitting]
  );

  const onPickFiles = (e) => {
    setError("");
    const picked = Array.from(e.target.files || []);
    e.target.value = "";
    if (!picked.length) return;

    const next = [...files];
    for (const file of picked) {
      if (next.length >= MAX_IMAGES) {
        setError(`Max ${MAX_IMAGES} images`);
        break;
      }
      if (!["image/jpeg", "image/png", "image/webp", "image/jpg"].includes(file.type)) {
        setError("Only JPEG, PNG, or WebP images");
        continue;
      }
      if (file.size > MAX_BYTES) {
        setError(`${file.name} exceeds 2 MB`);
        continue;
      }
      next.push(file);
    }
    setFiles(next);
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError("");
    try {
      const uploaded = await uploadSupportFilesToS3(files);
      const data = await createSupportTicket({
        type,
        body: body.trim(),
        attachments: uploaded.map(({ key, mime, size }) => ({ key, mime, size })),
      });
      const id = data?.ticket?._id;
      router.replace(id ? `/support/${id}` : "/support");
    } catch (err) {
      setError(err.message || "Failed to create ticket");
    } finally {
      setSubmitting(false);
    }
  };

  if (user && !isBroker) return null;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Support</p>
          <h1 className={styles.title}>Raise ticket</h1>
          <p className={styles.copy}>
            Describe the issue and attach screenshots if useful.
          </p>
        </div>
        <Link href="/support" className={styles.secondaryBtn}>
          Back
        </Link>
      </header>

      <form className={styles.form} onSubmit={onSubmit}>
        <div className={styles.field}>
          <span className={styles.label}>Issue type</span>
          <div className={styles.chips}>
            {SUPPORT_TYPES.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`${styles.chip} ${type === t.id ? styles.chipActive : ""}`}
                onClick={() => setType(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="support-body">
            Description
          </label>
          <textarea
            id="support-body"
            className={styles.textArea}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Describe the issue in detail…"
            required
          />
        </div>

        <div className={styles.field}>
          <span className={styles.label}>Attachments</span>
          <p className={styles.hint}>Up to {MAX_IMAGES} images · max 2 MB each</p>
          <div className={styles.fileRow}>
            <label className={styles.secondaryBtn}>
              Add images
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
              {previews.map((src, i) => (
                <img key={src} src={src} alt="" className={styles.thumb} />
              ))}
            </div>
          ) : null}
        </div>

        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}

        <button type="submit" className={styles.primaryBtn} disabled={!canSubmit}>
          {submitting ? "Submitting…" : "Submit ticket"}
        </button>
      </form>
    </div>
  );
}
