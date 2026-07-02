/** Route prefixes reachable without an authenticated session. */
const PUBLIC_PREFIXES = ['/login', '/auth']

/**
 * True when `pathname` is a public route (exact match or nested under a public
 * prefix). Used by the proxy to decide whether to redirect to /login.
 */
export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + '/'),
  )
}
