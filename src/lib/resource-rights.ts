export type ResourceLicence = {
  licenceType: string | null;
  rightsHolder: string | null;
  territory: string | null;
  validFrom: string | null;
  validTo: string | null;
  terms: string | null;
  evidenceUrl: string | null;
  downloadAllowed: boolean | null;
};

/** Published status is checked separately. A record is not proof of legal clearance. */
export function permitsResource(licence: ResourceLicence | null, intent: "view" | "download" | "link", today = new Date().toISOString().slice(0, 10)): boolean {
  if (!licence || !licence.rightsHolder?.trim() || licence.territory?.toLowerCase() !== "worldwide") return false;
  const dateOkay = (value: string | null) => {
    if (!value) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const time = Date.parse(`${value}T00:00:00Z`);
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
  };
  if (!dateOkay(licence.validFrom) || !dateOkay(licence.validTo)) return false;
  if ((licence.validFrom && licence.validFrom > today) || (licence.validTo && licence.validTo < today)) return false;
  if (!["original", "creative_commons", "licensed", "written_permission", "link_only"].includes(licence.licenceType ?? "")) return false;
  if (licence.licenceType !== "original" && !licence.terms?.trim() && !licence.evidenceUrl?.trim()) return false;
  if (intent === "link") return true;
  if (licence.licenceType === "link_only") return false;
  return intent === "view" || licence.downloadAllowed === true;
}
export function isSafeExternalResource(url: string | null): boolean {
  if (!url) return false;
  try { return new URL(url).protocol === "https:"; } catch { return false; }
}
