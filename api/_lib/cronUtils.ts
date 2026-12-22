/** Validates the Vercel Cron Authorization Bearer header against CRON_SECRET. */
export function isAuthorizedCronRequest(
  authHeader: string | undefined,
  secret: string | undefined,
): boolean {
  if (!secret || !secret.trim()) return false;
  return authHeader === `Bearer ${secret.trim()}`;
}

/** Returns true when a series's latest release number or label has changed. */
export function hasReleaseChanged(
  prevNumber: number | null,
  prevLabel: string | null,
  nextNumber: number | null,
  nextLabel: string | null,
): boolean {
  return nextNumber !== prevNumber || nextLabel !== prevLabel;
}
