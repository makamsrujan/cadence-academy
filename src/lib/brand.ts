/**
 * Brand is intentionally data, not copy scattered through components: the name
 * has not been finalised, so a deployment can rebrand without a code change.
 */
export const BRAND = {
  name: process.env.NEXT_PUBLIC_BRAND_NAME ?? "Cadence Academy",
  shortName: process.env.NEXT_PUBLIC_BRAND_SHORT_NAME ?? "Cadence",
  mark: process.env.NEXT_PUBLIC_BRAND_MARK ?? "CA",
  tagline: "An independent academy for Trinity College London qualifications",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "support@example.com",
} as const;

/** Namespaced storage prefix so a second deployment does not collide. */
export const STORAGE_PREFIX = process.env.NEXT_PUBLIC_STORAGE_PREFIX ?? "cadence";
