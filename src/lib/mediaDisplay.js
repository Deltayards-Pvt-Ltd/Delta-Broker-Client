/** Prefer thumb for on-screen display; fall back to original for older assets. */
export function displayImageUrl(thumb, original) {
  const t = String(thumb || "").trim();
  if (t) return t;
  return String(original || "").trim();
}

export function projectCoverDisplay(p) {
  if (!p) return "";
  return (
    displayImageUrl(p.coverImageThumb, p.coverImage) ||
    displayImageUrl(p.bannerImageThumb, p.bannerImage) ||
    String(p.logo || "").trim()
  );
}

export function projectBannerDisplay(p) {
  if (!p) return "";
  return (
    displayImageUrl(p.bannerImageThumb, p.bannerImage) ||
    displayImageUrl(p.coverImageThumb, p.coverImage)
  );
}

export function galleryDisplayUrl(g) {
  return displayImageUrl(g?.imageThumb, g?.image);
}

/** Original gallery URL — share / download only. */
export function galleryOriginalUrl(g) {
  return String(g?.image || "").trim();
}

export function layoutDisplayUrl(layout) {
  if (!layout) return "";
  const thumbs = Array.isArray(layout.imagesThumb) ? layout.imagesThumb : [];
  const images = Array.isArray(layout.images) ? layout.images : [];
  if (images.length) {
    return displayImageUrl(thumbs[0], images[0]);
  }
  return displayImageUrl(layout.imageThumb, layout.image);
}

/** Original layout URL — share / download only. */
export function layoutOriginalUrl(layout) {
  return layout?.image || layout?.images?.[0] || "";
}
