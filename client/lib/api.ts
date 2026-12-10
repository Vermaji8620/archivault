export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

const API_CACHE_TTL_MS = 30_000
const responseCache = new Map<string, { expiresAt: number; value: unknown }>()
const inFlightGets = new Map<string, Promise<unknown>>()
const cacheChannel = typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined'
  ? new BroadcastChannel('archivault-api-cache')
  : null
let cacheGeneration = 0

function clearApiCache(broadcast = true) {
  cacheGeneration += 1
  responseCache.clear()
  inFlightGets.clear()
  if (broadcast) cacheChannel?.postMessage('clear')
}

cacheChannel?.addEventListener('message', (event) => {
  if (event.data === 'clear') clearApiCache(false)
})

function canCacheGet(path: string, method: string) {
  if (typeof window === 'undefined' || method !== 'GET') return false
  return path !== '/api' && !path.startsWith('/api/auth') && !path.startsWith('/api/health')
}

function cloneResponse<T>(value: T): T {
  return typeof structuredClone === 'function' ? structuredClone(value) : value
}

export function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const apiPath = path.startsWith('/api/') ? path : `/api/${path.replace(/^\/+/, '')}`
  const method = (init.method ?? 'GET').toUpperCase()
  const isSessionChange = apiPath === '/api/auth/login' || apiPath === '/api/auth/logout'
  if (isSessionChange) clearApiCache()

  const cacheableGet = canCacheGet(apiPath, method)
  if (cacheableGet) {
    const cached = responseCache.get(apiPath)
    if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cloneResponse(cached.value as T))
    if (cached) responseCache.delete(apiPath)

    const pending = inFlightGets.get(apiPath)
    if (pending) return pending.then((value) => cloneResponse(value as T))
  }

  const headers = new Headers(init.headers)
  if (typeof init.body === 'string' && !headers.has('content-type')) {
    headers.set('content-type', 'application/json')
  }

  const requestGeneration = cacheGeneration
  const request = fetch(apiPath, {
    ...init,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
  }).then(async (response) => {
    const result = await response.json().catch(() => ({})) as { error?: string } & T
    if (!response.ok) {
      if (response.status === 401) clearApiCache()
      throw new ApiError(result.error || 'The request could not be completed.', response.status)
    }

    if (method !== 'GET') {
      clearApiCache()
    } else if (cacheableGet && requestGeneration === cacheGeneration) {
      responseCache.set(apiPath, { expiresAt: Date.now() + API_CACHE_TTL_MS, value: cloneResponse(result) })
    }
    return result
  })

  if (!cacheableGet) return request

  const trackedRequest = request.finally(() => {
    if (inFlightGets.get(apiPath) === trackedRequest) inFlightGets.delete(apiPath)
  })
  inFlightGets.set(apiPath, trackedRequest)
  return trackedRequest.then((value) => cloneResponse(value))
}

export type AuthRole = 'admin' | 'editor' | 'viewer'

export interface AuthUser {
  id: string
  name: string
  email: string
  role: AuthRole
}

export interface ApiList<T> {
  data: T[]
  count: number
}
