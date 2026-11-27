/** Join MCP API routes with `ERUDA_AI_RELAY_URL` (supports subpath deploy e.g. `/eruda-mcp`). */
export function resolveRelayRequestUrl(relayBase: string, route: string): URL {
  const base = new URL(relayBase)
  const { pathname: routePath, search, hash } = splitRoute(route)
  const prefix = base.pathname.replace(/\/+$/, '')
  base.pathname = `${prefix}${routePath}` || '/'
  if (search) {
    base.search = search.startsWith('?') ? search.slice(1) : search
  }
  if (hash) {
    base.hash = hash.startsWith('#') ? hash.slice(1) : hash
  }
  return base
}

function splitRoute(route: string): { pathname: string; search: string; hash: string } {
  let rest = route.startsWith('/') ? route : `/${route}`
  let hash = ''
  const hashIdx = rest.indexOf('#')
  if (hashIdx >= 0) {
    hash = rest.slice(hashIdx)
    rest = rest.slice(0, hashIdx)
  }
  let search = ''
  const queryIdx = rest.indexOf('?')
  if (queryIdx >= 0) {
    search = rest.slice(queryIdx)
    rest = rest.slice(0, queryIdx)
  }
  return { pathname: rest, search, hash }
}