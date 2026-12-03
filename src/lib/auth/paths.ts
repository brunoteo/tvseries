/** Route prefixes reachable without an authenticated session. */
const PUBLIC_PREFIXES = ['/login', '/auth']

/** Exact routes reachable without an authenticated session. */
const PUBLIC_EXACT = ['/manifest.webmanifest', '/sw.js', '/offline.html']

/**
 * True when `pathname` is a public route (exact match or nested under a public
 * prefix). Used by the proxy to decide whether to redirect to /login.
 */
export function isPublicPath(pathname: string): boolean {
  if (PUBLIC_EXACT.some((path) => pathname === path)) {
    return true
  }
  return PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + '/'),
  )
}
