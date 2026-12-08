import type { ChartTone } from './theme'

/**
 * Mock data for the frontend demo.
 *
 * Two kinds of numbers live here:
 *  - CASE_STUDY: figures from the ArchiVault case study. Shown with a "Case study" tag.
 *  - Everything else: illustrative sample data. Shown with a "Sample" tag.
 * Nothing here is fetched from SharePoint, Google Drive or any live system.
 */

export const CASE_STUDY = {
  chunks: '500K+',
  accuracy: 84,
  pilotCustomers: 3,
  activeConnectors: 2,
  tagline: 'Turn Institutional Knowledge Into Intelligent Insights.',
}

export const USER = { name: 'Simone Mercer', first: 'Simone', role: 'Knowledge Lead', initials: 'SM', email: 'simone.mercer@example.com' }
export const WORKSPACE = { name: 'Hale & Partners', plan: 'Pilot', region: 'US East (Azure)', created: 'Aug 2026' }

export type SourceId = 'sharepoint' | 'gdrive' | 'fileserver' | 'upload'
export const SOURCE_LABEL: Record<SourceId, string> = {
  sharepoint: 'SharePoint',
  gdrive: 'Google Drive',
  fileserver: 'Network File Server',
  upload: 'Workspace Upload',
}

export type DocStatus = 'Indexed' | 'Processing' | 'Failed' | 'Queued'
export type DocType = 'PDF' | 'DOCX' | 'PPTX' | 'XLSX' | 'TXT'

export interface Doc {
  id: string
  name: string
  type: DocType
  source: SourceId
  folder: string
  indexed: string // ISO date
  status: DocStatus
  size: string
  pages: number
  chunks: number
  author: string
  tags: ('recent' | 'shared' | 'archived')[]
  excerpt: string
  hasStoredFile?: boolean
}

export const FOLDERS = ['Engagements', 'Research', 'Legal Advisory', 'Firm Reviews', 'Proposals'] as const

export const DOCS: Doc[] = [
  { id: 'd1', name: 'Enterprise Strategy Review 2025', type: 'PDF', source: 'sharepoint', folder: 'Engagements', indexed: '2026-12-02', status: 'Indexed', size: '6.2 MB', pages: 84, chunks: 312, author: 'M. Alvarez', tags: ['recent', 'shared'], excerpt: 'The recommended operating model consolidates regional strategy teams into a single portfolio office with quarterly capital reviews.' },
  { id: 'd2', name: 'Client Engagement Report – Operating Model', type: 'DOCX', source: 'gdrive', folder: 'Engagements', indexed: '2026-12-01', status: 'Indexed', size: '2.1 MB', pages: 46, chunks: 168, author: 'R. Okafor', tags: ['recent'], excerpt: 'Sustained executive sponsorship was the strongest predictor of whether recommendations reached implementation.' },
  { id: 'd3', name: 'Engagement Retrospectives 2018–2025', type: 'XLSX', source: 'gdrive', folder: 'Firm Reviews', indexed: '2026-11-29', status: 'Indexed', size: '1.4 MB', pages: 12, chunks: 94, author: 'Knowledge team', tags: ['shared'], excerpt: 'Data availability and quality was cited as a delay factor in 15 of 42 engagements.' },
  { id: 'd4', name: 'Legal Advisory Memo – Cross-border Data', type: 'DOCX', source: 'sharepoint', folder: 'Legal Advisory', indexed: '2026-11-27', status: 'Processing', size: '820 KB', pages: 18, chunks: 0, author: 'L. Chen', tags: ['recent'], excerpt: 'Transfer impact assessments were completed for each processor located outside the jurisdiction.' },
  { id: 'd5', name: 'Supply Chain Resilience Assessment', type: 'PPTX', source: 'sharepoint', folder: 'Engagements', indexed: '2026-11-22', status: 'Indexed', size: '14.8 MB', pages: 62, chunks: 141, author: 'D. Patel', tags: ['shared'], excerpt: 'Dual-sourcing the top twelve components cut single-supplier exposure from 64% to 22% of spend.' },
  { id: 'd6', name: 'Annual Business Performance Review', type: 'PDF', source: 'sharepoint', folder: 'Firm Reviews', indexed: '2026-11-18', status: 'Indexed', size: '5.3 MB', pages: 96, chunks: 355, author: 'Finance office', tags: [], excerpt: 'Improvements were most durable where operating changes were matched with revised incentives.' },
  { id: 'd7', name: 'Market Entry Proposal – Southeast Asia', type: 'DOCX', source: 'gdrive', folder: 'Proposals', indexed: '2026-11-15', status: 'Indexed', size: '1.9 MB', pages: 34, chunks: 121, author: 'S. Mercer', tags: [], excerpt: 'A phased entry through a local distribution partner lowers upfront capital while preserving brand control.' },
  { id: 'd8', name: 'Healthcare Market Research 2024', type: 'PDF', source: 'gdrive', folder: 'Research', indexed: '2026-11-12', status: 'Indexed', size: '3.6 MB', pages: 64, chunks: 186, author: 'Research team', tags: ['shared'], excerpt: 'Ambulatory and virtual-care channels are expected to absorb a growing share of outpatient volume.' },
  { id: 'd9', name: 'Pricing Transformation Playbook', type: 'PPTX', source: 'sharepoint', folder: 'Research', indexed: '2026-11-08', status: 'Failed', size: '22.5 MB', pages: 0, chunks: 0, author: 'Unknown', tags: [], excerpt: 'File is password-protected, so content could not be extracted.' },
  { id: 'd10', name: 'Due Diligence Checklist – Mid-market M&A', type: 'XLSX', source: 'sharepoint', folder: 'Legal Advisory', indexed: '2026-11-04', status: 'Indexed', size: '310 KB', pages: 6, chunks: 38, author: 'Transactions group', tags: [], excerpt: 'Material contracts with change-of-control clauses must be flagged before signing.' },
  { id: 'd11', name: 'Digital Roadmap Workshop Notes', type: 'DOCX', source: 'gdrive', folder: 'Engagements', indexed: '2026-10-30', status: 'Indexed', size: '640 KB', pages: 9, chunks: 27, author: 'Workshop team', tags: ['archived'], excerpt: 'Initiatives were scored on value, feasibility and time-to-impact to build the roadmap.' },
  { id: 'd12', name: 'Regulatory Compliance Program Review 2019', type: 'PDF', source: 'sharepoint', folder: 'Legal Advisory', indexed: '2026-10-21', status: 'Indexed', size: '4.1 MB', pages: 58, chunks: 204, author: 'Compliance practice', tags: ['archived'], excerpt: 'Control testing was centralised, reducing duplicated reviews across business units.' },
  { id: 'd13', name: 'Q4 Partner Meeting Notes', type: 'DOCX', source: 'gdrive', folder: 'Firm Reviews', indexed: '2026-12-03', status: 'Queued', size: '210 KB', pages: 5, chunks: 0, author: 'Partner office', tags: ['recent'], excerpt: 'Waiting in the queue for content extraction.' },
]

/* ---------------- AI search ---------------- */

export interface Citation {
  docId: string
  location: string
  passage: string
  relevance: number
}
export interface Answer {
  q: string
  summary: string
  points: { text: string; cites: number[] }[]
  closing: string
  citations: Citation[]
  scanned: string
}

export const ANSWERS: Answer[] = [
  {
    q: 'What were the key findings from our previous consulting engagements?',
    scanned: '42 engagement retrospectives',
    summary: 'Across 42 archived engagement retrospectives, three findings come up again and again:',
    points: [
      { text: 'Data quality problems were the most common cause of delayed recommendations, cited in 15 of 42 engagements.', cites: [1] },
      { text: 'Engagements with an active executive sponsor on the client side were far more likely to reach implementation.', cites: [2] },
      { text: 'Gains lasted longest where operating changes were paired with changes to incentives.', cites: [3] },
    ],
    closing: 'Ask a follow-up to break these findings down by practice area or year.',
    citations: [
      { docId: 'd3', location: 'Sheet "Themes", row 18', passage: 'data availability and quality was cited as a delay factor in 15 of 42 engagements', relevance: 94 },
      { docId: 'd2', location: 'Page 5', passage: 'sustained executive sponsorship was the strongest predictor of whether recommendations reached implementation', relevance: 90 },
      { docId: 'd6', location: 'Page 21', passage: 'improvements were most durable where operating changes were matched with revised incentives', relevance: 86 },
    ],
  },
  {
    q: 'Find historical reports related to enterprise strategy.',
    scanned: '1,284 documents tagged strategy',
    summary: 'I found 11 reports tagged enterprise strategy. The three most relevant are:',
    points: [
      { text: 'Enterprise Strategy Review 2025: a portfolio-office operating model with quarterly capital reviews.', cites: [1] },
      { text: 'Market Entry Proposal – Southeast Asia: a phased, partner-led entry strategy.', cites: [2] },
      { text: 'Supply Chain Resilience Assessment: strategic sourcing choices and their risk impact.', cites: [3] },
    ],
    closing: 'All three include reusable frameworks in their appendices.',
    citations: [
      { docId: 'd1', location: 'Page 3', passage: 'the recommended operating model consolidates regional strategy teams into a single portfolio office', relevance: 96 },
      { docId: 'd7', location: 'Page 11', passage: 'a phased entry through a local distribution partner lowers upfront capital while preserving brand control', relevance: 88 },
      { docId: 'd5', location: 'Slide 14', passage: 'dual-sourcing the top twelve components cut single-supplier exposure from 64% to 22% of spend', relevance: 83 },
    ],
  },
  {
    q: 'What solutions did we recommend for similar client challenges?',
    scanned: '318 recommendation sections',
    summary: 'For clients facing slow decision-making and fragmented ownership, we most often recommended:',
    points: [
      { text: 'A single portfolio office that owns strategic priorities and capital allocation.', cites: [1] },
      { text: 'Dual-sourcing critical inputs to reduce concentration risk.', cites: [2] },
      { text: 'Incentive changes alongside operating changes, so new ways of working stick.', cites: [3] },
    ],
    closing: 'Tell me the client challenge in a sentence and I can narrow this to the closest matches.',
    citations: [
      { docId: 'd1', location: 'Page 3', passage: 'consolidates regional strategy teams into a single portfolio office with quarterly capital reviews', relevance: 92 },
      { docId: 'd5', location: 'Slide 14', passage: 'dual-sourcing the top twelve components cut single-supplier exposure', relevance: 87 },
      { docId: 'd6', location: 'Page 21', passage: 'operating changes were matched with revised incentives', relevance: 84 },
    ],
  },
  {
    q: 'Summarize previous engagement records related to this project.',
    scanned: '6 related engagement records',
    summary: 'Using your open project (operating model redesign) as the reference, six earlier records are related. In short:',
    points: [
      { text: 'Two prior operating model engagements used the same diagnostic and wave-based rollout.', cites: [1] },
      { text: 'Workshop notes include a prioritisation framework reused on four later engagements.', cites: [2] },
      { text: 'Both earlier teams flagged executive sponsorship as the main risk to delivery.', cites: [1] },
    ],
    closing: 'Open any source to see the full passage, or ask for a one-page brief.',
    citations: [
      { docId: 'd2', location: 'Page 11', passage: 'workloads were grouped into migration waves based on dependency mapping and business criticality', relevance: 91 },
      { docId: 'd11', location: 'Page 2', passage: 'initiatives were scored on value, feasibility and time-to-impact to build the roadmap', relevance: 85 },
    ],
  },
]

export const RECENT_SEARCHES = [
  'Change-of-control clauses in past M&A diligence',
  'Healthcare outpatient strategy recommendations',
  'Pricing transformation lessons learned',
]

/* ---------------- Charts (illustrative) ---------------- */

export type Range = '7D' | '30D' | '90D'

export const INGESTION: Record<Range, { label: string; docs: number; chunks: number }[]> = {
  '7D': ['Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed'].map((label, i) => ({ label, docs: [182, 240, 64, 41, 268, 301, 255][i], chunks: [6.1, 8.4, 2.2, 1.4, 9.3, 10.6, 8.9][i] })),
  '30D': ['Nov 4', 'Nov 8', 'Nov 12', 'Nov 16', 'Nov 20', 'Nov 24', 'Nov 28', 'Dec 2'].map((label, i) => ({ label, docs: [620, 710, 680, 840, 910, 870, 990, 1040][i], chunks: [21, 24, 23, 29, 31, 30, 34, 36][i] })),
  '90D': ['Sep', 'Sep', 'Oct', 'Oct', 'Oct', 'Nov', 'Nov', 'Nov', 'Dec'].map((label, i) => ({ label: label + ' ' + (i + 1), docs: [1800, 2100, 2350, 2200, 2700, 2900, 3150, 3300, 3520][i], chunks: [62, 70, 81, 76, 92, 99, 108, 114, 121][i] })),
}

export const QUERIES: Record<Range, { label: string; queries: number; accuracy: number }[]> = {
  '7D': ['Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed'].map((label, i) => ({ label, queries: [410, 452, 120, 96, 498, 530, 512][i], accuracy: [83, 84, 82, 85, 84, 84, 84][i] })),
  '30D': ['Nov 4', 'Nov 8', 'Nov 12', 'Nov 16', 'Nov 20', 'Nov 24', 'Nov 28', 'Dec 2'].map((label, i) => ({ label, queries: [1450, 1620, 1580, 1800, 1910, 1860, 2040, 2180][i], accuracy: [80, 81, 81, 82, 83, 83, 84, 84][i] })),
  '90D': ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8', 'W9'].map((label, i) => ({ label, queries: [2900, 3200, 3350, 3600, 3900, 4100, 4380, 4600, 4820][i], accuracy: [76, 77, 79, 80, 81, 82, 83, 84, 84][i] })),
}

// `tone` is resolved to a light- or dark-theme color by useChartColors().
export const STATUS_BREAKDOWN: { name: string; value: number; tone: ChartTone }[] = [
  { name: 'Indexed', value: 8640, tone: 'brand' },
  { name: 'Processing', value: 412, tone: 'soft' },
  { name: 'Queued', value: 198, tone: 'softer' },
  { name: 'Failed', value: 37, tone: 'warn' },
]

export const SOURCE_SPLIT: { name: string; value: number; tone: ChartTone }[] = [
  { name: 'SharePoint', value: 62, tone: 'brand' },
  { name: 'Google Drive', value: 38, tone: 'soft' },
]

export const CATEGORIES = [
  { name: 'Strategy', value: 26 },
  { name: 'Operations', value: 19 },
  { name: 'Legal advisory', value: 17 },
  { name: 'Financial services', value: 14 },
  { name: 'Healthcare', value: 12 },
  { name: 'M&A', value: 9 },
]

/* ---------------- Team ---------------- */

export type Role = 'Admin' | 'Editor' | 'Viewer'
export interface Member {
  id: string
  name: string
  email: string
  role: Role
  team: string
  status: 'Active' | 'Invited'
  last: string
}
export const MEMBERS: Member[] = [
  { id: 'm1', name: 'Simone Mercer', email: 'simone.mercer@example.com', role: 'Admin', team: 'Knowledge Management', status: 'Active', last: 'Now' },
  { id: 'm2', name: 'Rafael Okafor', email: 'rafael.okafor@example.com', role: 'Editor', team: 'Strategy', status: 'Active', last: '12 min ago' },
  { id: 'm3', name: 'Lena Chen', email: 'lena.chen@example.com', role: 'Editor', team: 'Legal Advisory', status: 'Active', last: '1 hour ago' },
  { id: 'm4', name: 'Dev Patel', email: 'dev.patel@example.com', role: 'Viewer', team: 'Operations', status: 'Active', last: 'Yesterday' },
  { id: 'm5', name: 'Marta Alvarez', email: 'marta.alvarez@example.com', role: 'Viewer', team: 'Financial Services', status: 'Active', last: '2 days ago' },
  { id: 'm6', name: 'Jonah Reyes', email: 'jonah.reyes@example.com', role: 'Viewer', team: 'Strategy', status: 'Invited', last: '—' },
]

export const PERMISSIONS: { label: string; roles: Record<Role, boolean> }[] = [
  { label: 'Search and ask the AI', roles: { Admin: true, Editor: true, Viewer: true } },
  { label: 'Open cited source documents', roles: { Admin: true, Editor: true, Viewer: true } },
  { label: 'Upload and tag documents', roles: { Admin: true, Editor: true, Viewer: false } },
  { label: 'Manage collections', roles: { Admin: true, Editor: true, Viewer: false } },
  { label: 'Connect data sources', roles: { Admin: true, Editor: false, Viewer: false } },
  { label: 'Manage members and roles', roles: { Admin: true, Editor: false, Viewer: false } },
]

export const ACTIVITY = [
  { who: 'Rafael Okafor', what: 'asked “What solutions did we recommend for similar client challenges?”', when: '12 min ago', kind: 'search' },
  { who: 'Google Drive', what: 'nightly sync finished: 88 documents indexed', when: '2 hours ago', kind: 'sync' },
  { who: 'Lena Chen', what: 'uploaded Legal Advisory Memo – Cross-border Data', when: '3 hours ago', kind: 'upload' },
  { who: 'Simone Mercer', what: 'invited Jonah Reyes as Viewer', when: 'Yesterday', kind: 'member' },
  { who: 'SharePoint', what: 'sync finished: 1,204 documents indexed, 2 failed', when: 'Yesterday', kind: 'sync' },
  { who: 'Dev Patel', what: 'created collection “Supply chain cases”', when: '2 days ago', kind: 'collection' },
] as const

export interface Notice { id: string; title: string; body: string; when: string; unread: boolean; kind: 'ok' | 'warn' | 'info' }
export const NOTIFICATIONS: Notice[] = [
  { id: 'n1', title: 'Google Drive sync complete', body: '88 new documents are now searchable.', when: '2h', unread: true, kind: 'ok' },
  { id: 'n2', title: '1 document failed to process', body: 'Pricing Transformation Playbook is password-protected.', when: '5h', unread: true, kind: 'warn' },
  { id: 'n3', title: 'Lena Chen shared a collection', body: '“Cross-border data matters” · 9 documents', when: '1d', unread: false, kind: 'info' },
]

export function formatDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}
