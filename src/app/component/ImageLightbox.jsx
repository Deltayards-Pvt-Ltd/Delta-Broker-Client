"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Minus,
  Plus,
  X,
} from "lucide-react";
import { downloadNamedImage } from "@/lib/downloadAsset";
import styles from "./ImageLightbox.module.css";

const MIN_Z = 1;
const MAX_Z = 4;
const STEP = 0.25;

/**
 * Full-screen image viewer — zoom + download.
 * images: [{ url, title? }]
 */
export default function ImageLightbox({
  open,
  images = [],
  initialIndex = 0,
  onClose,
}) {
  const list = useMemo(
    () => (images || []).filter((img) => img?.url),
    [images]
  );
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [dlBusy, setDlBusy] = useState(false);
  const [dlError, setDlError] = useState("");

  useEffect(() => {
    if (!open) return;
    setIndex(Math.min(Math.max(initialIndex, 0), Math.max(list.length - 1, 0)));
    setZoom(1);
    setDlBusy(false);
    setDlError("");
  }, [open, initialIndex, list.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
      if (e.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1));
      if (e.key === "ArrowRight")
        setIndex((i) => Math.min(list.length - 1, i + 1));
      if (e.key === "+" || e.key === "=")
        setZoom((z) => Math.min(MAX_Z, +(z + STEP).toFixed(2)));
      if (e.key === "-")
        setZoom((z) => Math.max(MIN_Z, +(z - STEP).toFixed(2)));
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose, list.length]);

  if (!open || !list.length) return null;

  const current = list[index] || list[0];
  const url = current.url;

  const onDownload = async () => {
    if (!url || dlBusy) return;
    setDlError("");
    setDlBusy(true);
    try {
      await downloadNamedImage(
        url,
        current.title || `support-${index + 1}`,
        "support"
      );
    } catch (err) {
      setDlError(err.message || "Download failed");
    } finally {
      setDlBusy(false);
    }
  };

  const onWheel = (e) => {
    e.preventDefault();
    const dir = e.deltaY < 0 ? 1 : -1;
    setZoom((z) =>
      Math.min(MAX_Z, Math.max(MIN_Z, +(z + dir * STEP).toFixed(2)))
    );
  };

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true">
      <div className={styles.topBar}>
        <button
          type="button"
          className={styles.iconBtn}
          aria-label="Close"
          onClick={onClose}
        >
          <X size={20} strokeWidth={1.75} />
        </button>
        <div className={styles.topCenter}>
          {current.title ? (
            <div className={styles.title}>{current.title}</div>
          ) : null}
          {list.length > 1 ? (
            <div className={styles.counter}>
              {index + 1} / {list.length}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          className={styles.iconBtn}
          aria-label="Download image"
          onClick={onDownload}
          disabled={dlBusy || !url}
        >
          <Download size={18} strokeWidth={1.75} />
        </button>
      </div>

      {dlError ? <p className={styles.error}>{dlError}</p> : null}

      <div className={styles.stage} onWheel={onWheel}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={current.title || "Attachment"}
          className={styles.image}
          style={{ transform: `scale(${zoom})` }}
          draggable={false}
        />
      </div>

      <div className={styles.bottomBar}>
        {list.length > 1 ? (
          <button
            type="button"
            className={styles.navBtn}
            disabled={index <= 0}
            onClick={() => {
              setIndex((i) => i - 1);
              setZoom(1);
            }}
          >
            <ChevronLeft size={16} />
            Prev
          </button>
        ) : null}
        <button
          type="button"
          className={styles.zoomBtn}
          disabled={zoom <= MIN_Z}
          onClick={() =>
            setZoom((z) => Math.max(MIN_Z, +(z - STEP).toFixed(2)))
          }
        >
          <Minus size={14} />
          Zoom out
        </button>
        <button
          type="button"
          className={styles.zoomBtn}
          onClick={() => setZoom(1)}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          className={styles.zoomBtn}
          disabled={zoom >= MAX_Z}
          onClick={() =>
            setZoom((z) => Math.min(MAX_Z, +(z + STEP).toFixed(2)))
          }
        >
          <Plus size={14} />
          Zoom in
        </button>
        {list.length > 1 ? (
          <button
            type="button"
            className={styles.navBtn}
            disabled={index >= list.length - 1}
            onClick={() => {
              setIndex((i) => i + 1);
              setZoom(1);
            }}
          >
            Next
            <ChevronRight size={16} />
          </button>
        ) : null}
      </div>
      <p className={styles.hint}>
        Scroll to zoom · Esc to close · arrows to navigate
      </p>
    </div>
  );
}
