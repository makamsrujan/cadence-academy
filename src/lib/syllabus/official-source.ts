/** URL identity only; a human must still verify the document, edition and content. */
export function isOfficialTrinitySource(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) return false;
    return ["trinitycollege.com", "trinitycollege.co.uk"].some((domain) => url.hostname === domain || url.hostname.endsWith(`.${domain}`));
  } catch { return false; }
}
