/** Black D — light UI. White D — dark UI. */
export const BRAND_LOGO_MARK_LIGHT = "/delta_logo.png";
export const BRAND_LOGO_MARK_DARK = "/delta_logo-light.png";

/** Same lockup as the mobile splash and header (includes the tagline). */
export const BRAND_WORDMARK_LIGHT = "/delta_wordmark_on_light.png";
export const BRAND_WORDMARK_DARK = "/delta_wordmark_on_dark.png";

export function brandLogoMarkSrc(isLight) {
  return isLight ? BRAND_LOGO_MARK_LIGHT : BRAND_LOGO_MARK_DARK;
}

export function brandWordmarkSrc(isLight) {
  return isLight ? BRAND_WORDMARK_LIGHT : BRAND_WORDMARK_DARK;
}

/** Auth / hero lockup on the light canvas. */
export const BRAND_LOGO_WITH_TEXT = BRAND_WORDMARK_LIGHT;
