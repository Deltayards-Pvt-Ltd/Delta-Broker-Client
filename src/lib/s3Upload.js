import { API_URL, getToken } from "@/lib/auth";
import { expandEntriesWithThumbs, formatBytes } from "@/lib/imageThumb";

const UPLOAD_TIMEOUT_MS = 600_000;

function corsBlockedError() {
  const err = new Error(
    "S3 blocked the upload. Add your admin domain to the bucket CORS rules in AWS S3 → Permissions → CORS."
  );
  err.code = "S3_CORS";
  return err;
}

/** PUT to presigned URL — fetch only sends Content-Type (matches signed headers). */
async function putToPresignedUrl(uploadUrl, file, meta = {}) {
  const contentType = file.type || "application/octet-stream";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPLOAD_TIMEOUT_MS);
  const label = meta.field || "file";
  const name = file.name || "unnamed";
  const sizeLabel = formatBytes(file.size);
  const started = performance.now();

  console.log(`[upload:s3] PUT start ${label}: "${name}" ${sizeLabel}`);

  try {
    const res = await fetch(uploadUrl, {
      method: "PUT",
      body: file,
      headers: { "Content-Type": contentType },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`S3 upload failed (${res.status})`);
    }
    const ms = Math.round(performance.now() - started);
    console.log(
      `[upload:s3] PUT done  ${label}: "${name}" ${sizeLabel} in ${ms}ms`
    );
  } catch (e) {
    console.error(
      `[upload:s3] PUT fail  ${label}: "${name}" ${sizeLabel}`,
      e?.message || e
    );
    if (e?.name === "TypeError" && String(e.message).includes("Failed to fetch")) {
      throw corsBlockedError();
    }
    if (e?.name === "AbortError") {
      throw new Error("Upload timed out");
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Presign + PUT files directly to S3 (bypasses body size limits).
 * @param {string} projectName
 * @param {{ field: string, file: File }[]} entries
 */
export async function uploadProjectFilesToS3(projectName, entries) {
  const rawEntries = (entries || []).filter((e) => e?.file instanceof File);
  if (!rawEntries.length) return [];

  const rawTotal = rawEntries.reduce((sum, e) => sum + (e.file.size || 0), 0);
  console.log(
    `[upload:project] "${projectName}" — ${rawEntries.length} file(s), total selected ${formatBytes(rawTotal)}`
  );

  // Originals + JPEG thumbs for display fields (cover/banner/gallery/layouts)
  const validEntries = await expandEntriesWithThumbs(rawEntries);

  const uploadTotal = validEntries.reduce(
    (sum, e) => sum + (e.file.size || 0),
    0
  );
  const thumbCount = validEntries.filter((e) =>
    String(e.field || "").endsWith("Thumb")
  ).length;
  console.log(
    `[upload:project] after thumbs: ${validEntries.length} object(s) to S3 (${thumbCount} thumb), total ${formatBytes(uploadTotal)}`
  );

  if (!API_URL) {
    throw new Error("NEXT_PUBLIC_BACKEND_URL is not set");
  }

  const token = getToken();
  const res = await fetch(`${API_URL}/api/projects/presign-uploads`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      projectName,
      files: validEntries.map(({ field, file }) => ({
        field,
        fileName: file.name,
        contentType: file.type || "application/octet-stream",
      })),
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success || !Array.isArray(data.uploads)) {
    throw new Error(data?.message || "Could not get upload URLs");
  }

  if (data.uploads.length !== validEntries.length) {
    throw new Error("Upload URL count mismatch");
  }

  const BATCH = 4;
  for (let i = 0; i < data.uploads.length; i += BATCH) {
    const slice = data.uploads.slice(i, i + BATCH);
    await Promise.all(
      slice.map((upload, j) => {
        const entry = validEntries[i + j];
        return putToPresignedUrl(upload.uploadUrl, entry.file, {
          field: entry.field,
        });
      })
    );
  }

  console.log(
    `[upload:project] done "${projectName}" — uploaded ${validEntries.length} object(s)`
  );

  return data.uploads.map((upload, i) => ({
    field: upload.field,
    publicUrl: upload.publicUrl,
    file: validEntries[i].file,
  }));
}

/**
 * Presign + PUT offer banner to S3.
 * @param {string} offerTitle
 * @param {{ field: string, file: File }[]} entries
 */
export async function uploadOfferFilesToS3(offerTitle, entries) {
  const validEntries = (entries || []).filter((e) => e?.file instanceof File);
  if (!validEntries.length) return [];

  if (!API_URL) {
    throw new Error("NEXT_PUBLIC_BACKEND_URL is not set");
  }

  const token = getToken();
  const res = await fetch(`${API_URL}/api/offers/presign-uploads`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      offerTitle,
      files: validEntries.map(({ field, file }) => ({
        field,
        fileName: file.name,
        contentType: file.type || "application/octet-stream",
      })),
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success || !Array.isArray(data.uploads)) {
    throw new Error(data?.message || "Could not get upload URLs");
  }

  if (data.uploads.length !== validEntries.length) {
    throw new Error("Upload URL count mismatch");
  }

  await Promise.all(
    data.uploads.map((upload, i) =>
      putToPresignedUrl(upload.uploadUrl, validEntries[i].file)
    )
  );

  return data.uploads.map((upload, i) => ({
    field: upload.field,
    publicUrl: upload.publicUrl,
    file: validEntries[i].file,
  }));
}

/**
 * Presign + PUT support ticket images (max 5, 2 MB each — enforced by API).
 * @param {File[]} files
 * @param {{ ticketId?: string }} [opts]
 * @returns {Promise<{ key: string, mime: string, size: number, publicUrl: string }[]>}
 */
export async function uploadSupportFilesToS3(files, opts = {}) {
  const valid = (files || []).filter((f) => f instanceof File);
  if (!valid.length) return [];

  if (!API_URL) {
    throw new Error("NEXT_PUBLIC_BACKEND_URL is not set");
  }

  const token = getToken();
  const res = await fetch(`${API_URL}/api/support/presign-uploads`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      ticketId: opts.ticketId || undefined,
      files: valid.map((file) => ({
        fileName: file.name,
        contentType: file.type || "image/jpeg",
        size: file.size,
      })),
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success || !Array.isArray(data.uploads)) {
    throw new Error(data?.message || "Could not get upload URLs");
  }
  if (data.uploads.length !== valid.length) {
    throw new Error("Upload URL count mismatch");
  }

  await Promise.all(
    data.uploads.map((upload, i) =>
      putToPresignedUrl(upload.uploadUrl, valid[i], { field: "support" })
    )
  );

  return data.uploads.map((upload, i) => ({
    key: upload.key,
    mime: upload.contentType || valid[i].type || "image/jpeg",
    size: valid[i].size || 1,
    publicUrl: upload.publicUrl,
  }));
}

export function galleryTitleFromFile(file) {
  return file.name.replace(/\s+/g, "_").split(".")[0];
}

/**
 * Pair original uploads with the thumb that follows them in upload order.
 * If a thumb failed to generate, that slot gets "".
 */
export function pairUrlsWithThumbs(uploaded, field) {
  const thumbField = `${field}Thumb`;
  const originals = [];
  const thumbs = [];
  const list = uploaded || [];
  for (let i = 0; i < list.length; i++) {
    if (list[i].field !== field) continue;
    originals.push(list[i]);
    const next = list[i + 1];
    if (next?.field === thumbField) {
      thumbs.push(next.publicUrl || "");
    } else {
      thumbs.push("");
    }
  }
  return { originals, thumbs };
}
