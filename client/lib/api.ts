export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const apiPath = path.startsWith('/api/') ? path : `/api/${path.replace(/^\/+/, '')}`
  const headers = new Headers(init.headers)
  if (typeof init.body === 'string' && !headers.has('content-type')) {
    headers.set('content-type', 'application/json')
  }

  return fetch(apiPath, {
    ...init,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
  }).then(async (response) => {
    const result = await response.json().catch(() => ({})) as { error?: string } & T
    if (!response.ok) throw new ApiError(result.error || 'The request could not be completed.', response.status)
    return result
  })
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
