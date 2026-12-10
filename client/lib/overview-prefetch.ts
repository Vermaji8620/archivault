import { apiRequest } from './api'
import type { ApiList } from './api'

interface OverviewDocument { id: string; source: string; status: string; indexed?: string | null; chunks?: number | null }
interface DashboardSource { id: string; name: string; status: string }
interface CaseStudy { facts?: { accuracy?: number } }
interface QueryActivityPoint extends Record<string, string | number> { label: string; queries: number }
interface AnalyticsQueryActivityResponse {
  data: {
    queryActivityByRange: Record<'7D' | '30D' | '90D', QueryActivityPoint[]>
  }
}

type OverviewRequests = [
  PromiseSettledResult<ApiList<OverviewDocument>>,
  PromiseSettledResult<ApiList<DashboardSource>>,
  PromiseSettledResult<ApiList<CaseStudy>>,
  PromiseSettledResult<AnalyticsQueryActivityResponse>,
]

interface OverviewResponse {
  data: {
    documents: OverviewDocument[]
    sources: DashboardSource[]
    caseStudy: CaseStudy[]
    queryActivityByRange: Record<'7D' | '30D' | '90D', QueryActivityPoint[]>
  }
}

const requestOverviewData = [
  () => apiRequest<ApiList<OverviewDocument>>('/api/documents'),
  () => apiRequest<ApiList<DashboardSource>>('/api/sources'),
  () => apiRequest<ApiList<CaseStudy>>('/api/case-study'),
  () => apiRequest<AnalyticsQueryActivityResponse>('/api/analytics/query-activity'),
] as const

let pendingOverviewData: Promise<OverviewRequests> | null = null
let overviewLoad: Promise<OverviewRequests> | null = null

function fetchOverviewData() {
  return apiRequest<OverviewResponse>('/api/overview').then(({ data }) => ([
    { status: 'fulfilled', value: { data: data.documents, count: data.documents.length } },
    { status: 'fulfilled', value: { data: data.sources, count: data.sources.length } },
    { status: 'fulfilled', value: { data: data.caseStudy, count: data.caseStudy.length } },
    { status: 'fulfilled', value: { data: { queryActivityByRange: data.queryActivityByRange } } },
  ] as OverviewRequests)).catch(() => (
    Promise.allSettled(requestOverviewData.map((request) => request())) as Promise<OverviewRequests>
  ))
}

export function prefetchOverviewData() {
  pendingOverviewData ??= fetchOverviewData()
  return pendingOverviewData
}

export async function loadOverviewData() {
  if (overviewLoad) return overviewLoad

  const pending = pendingOverviewData ?? fetchOverviewData()
  overviewLoad = pending.then((results) => Promise.all(results.map((result, index) => {
    if (result.status === 'fulfilled') return Promise.resolve(result)
    return requestOverviewData[index]().then(
      (value) => ({ status: 'fulfilled', value }) as PromiseFulfilledResult<typeof value>,
      (reason: unknown) => ({ status: 'rejected', reason }) as PromiseRejectedResult,
    )
  })) as Promise<OverviewRequests>)

  const currentLoad = overviewLoad
  setTimeout(() => {
    if (overviewLoad === currentLoad) {
      overviewLoad = null
      pendingOverviewData = null
    }
  }, 0)

  return overviewLoad
}
