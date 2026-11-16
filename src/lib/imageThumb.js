/** Fields that get a display thumbnail uploaded alongside the original. */
export const THUMB_UPLOAD_FIELDS = new Set([
  "coverImage",
  "bannerImage",
  "galleryImages",
  "galleryNewImages",
  "layoutImages",
  "newlayoutImages",
]);

/** Map original upload field → companion thumb field name. */
export function thumbFieldName(field) {
  if (!THUMB_UPLOAD_FIELDS.has(field)) return null;
  return `${field}Thumb`;
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function isImageFile(file) {
  if (!(file instanceof File) && !(file instanceof Blob)) return false;
  const type = String(file.type || "").toLowerCase();
  if (type.startsWith("image/")) {
    return !type.includes("svg");
  }
  const name = String(file.name || "").toLowerCase();
  return /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(name);
}

/**
 * Resize an image File to a JPEG thumb for fast app/web display.
 * Original is still uploaded separately for share/download.
 *
 * @param {File} file
 * @param {{ maxEdge?: number, quality?: number, field?: string }} [opts]
 * @returns {Promise<File|null>}
 */
export async function makeJpegThumb(file, opts = {}) {
  if (!isImageFile(file)) return null;

  const maxEdge = opts.maxEdge ?? 1280;
  const quality = opts.quality ?? 0.82;
  const field = opts.field || "image";
  const origSize = file.size || 0;

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch (err) {
    // HEIC / odd formats may fail in some browsers — skip thumb, keep original only
    console.warn(
      `[thumb] ${field}: could not decode "${file.name}" (${formatBytes(origSize)}) — ${err?.message || err}. Keeping original only.`
    );
    return null;
  }

  try {
    const { width, height } = bitmap;
    if (!width || !height) return null;

    const scale = Math.min(1, maxEdge / Math.max(width, height));
    // Already small enough and JPEG-ish — still re-encode lightly for size consistency
    const tw = Math.max(1, Math.round(width * scale));
    const th = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0, tw, th);

    const blob = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", quality)
    );
    if (!blob) return null;

    const base = String(file.name || "image")
      .replace(/\s+/g, "_")
      .replace(/\.[^/.]+$/, "");
    const thumb = new File([blob], `${base}_thumb.jpg`, { type: "image/jpeg" });
    const savedPct =
      origSize > 0
        ? `${Math.round((1 - thumb.size / origSize) * 100)}% smaller`
        : "n/a";

    console.log(
      `[thumb] ${field}: "${file.name}" ${width}×${height} ${formatBytes(origSize)} → thumb ${tw}×${th} ${formatBytes(thumb.size)} (${savedPct})`
    );

    return thumb;
  } finally {
    try {
      bitmap.close?.();
    } catch {
      /* ignore */
    }
  }
}

/**
 * For each image entry that needs a thumb, append a companion upload entry.
 * Videos/PDFs pass through unchanged.
 *
 * @param {{ field: string, file: File }[]} entries
 */
export async function expandEntriesWithThumbs(entries) {
  const out = [];
  for (const entry of entries || []) {
    if (!entry?.file) continue;

    console.log(
      `[upload:prepare] ${entry.field}: "${entry.file.name}" ${formatBytes(entry.file.size)} (${entry.file.type || "unknown type"})`
    );

    out.push(entry);

    const thumbField = thumbFieldName(entry.field);
    if (!thumbField || !isImageFile(entry.file)) continue;

    const thumb = await makeJpegThumb(entry.file, { field: entry.field });
    if (thumb) {
      out.push({ field: thumbField, file: thumb });
    } else {
      console.warn(
        `[thumb] ${entry.field}: no thumbnail created for "${entry.file.name}" — display will use original`
      );
    }
  }
  return out;
}
