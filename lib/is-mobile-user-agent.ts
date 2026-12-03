/** Rough UA check for SSR so `/` can pick mobile-v2 without a hydration flash. */
export function isMobileUserAgent(userAgent: string | null | undefined): boolean {
  if (!userAgent) return false
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
    userAgent,
  )
}

/** Matches Tailwind `sm:` (640px) — below this, mobile-v2 is the primary list UI. */
export const MOBILE_VIEWPORT_QUERY = '(max-width: 639px)'
