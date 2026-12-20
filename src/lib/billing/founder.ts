/** Financial controls require both an administrator role and a configured founder account. */
export function isFounder(user: { id: string; role: string } | null, founderId = process.env.FOUNDER_USER_ID): boolean {
  return Boolean(user && user.role === "admin" && founderId && user.id === founderId);
}
