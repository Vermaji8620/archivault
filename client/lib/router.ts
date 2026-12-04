export type RouteId = 'overview' | 'search' | 'documents' | 'sources' | 'analytics' | 'team' | 'settings'

export const ROUTES: { id: RouteId; label: string; href: `/${RouteId}` }[] = [
  { id: 'overview', label: 'Overview', href: '/overview' },
  { id: 'search', label: 'AI Knowledge Search', href: '/search' },
  { id: 'documents', label: 'Documents', href: '/documents' },
  { id: 'sources', label: 'Data Sources', href: '/sources' },
  { id: 'analytics', label: 'Analytics', href: '/analytics' },
  { id: 'team', label: 'Team & Workspace', href: '/team' },
  { id: 'settings', label: 'Settings', href: '/settings' },
]
