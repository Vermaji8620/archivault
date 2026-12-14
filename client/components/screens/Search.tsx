'use client'

import Link from 'next/link'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { AlertCircle, ArrowUpRight, Clock, CornerDownLeft, FileSearch, Filter, History, Loader2, RotateCcw, Search, ShieldCheck, Sparkles, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Card, FileBadge, PageHeader, Section, Segmented, Skeleton, SourceIcon, cx } from '../ui'
import { ApiError, apiRequest } from '../../lib/api'
import type { ApiList } from '../../lib/api'
import { ANSWERS, formatDate } from '../../lib/data'
import type { DocType } from '../../lib/data'
import { ease, fadeUp, listVariants } from '../../lib/motion'

type DateFilter = 'any' | '1y' | '5y'
type SearchPassage = {
  documentId: string
  name: string
  type: DocType
  source: string
  sourceName: string
  folder: string
  indexed: string | null
  author: string | null
  size: string | null
  passage: string
  location: string
  relevance: number
}
type SearchAnswerExcerpt = { text: string; passageIndex: number }
type RecentSearch = {
  key: string
  query: string
  sourceFilter: string
  dateFilter: DateFilter
  outcome: 'matched' | 'no_match'
  resultCount: number
  createdAt: string
}
type SearchResponse = {
  data: {
    query: string
    passages: SearchPassage[]
    answer: { excerpts: SearchAnswerExcerpt[] }
    totalMatches: number
    searchedPassages: number
    totalDocuments: number
    recentSearch: RecentSearch
  }
}
type ApiSource = { id: string; name: string }
type SearchChunkCountResponse = { data: { indexedChunks: number | null } }

const SUGGESTIONS = ANSWERS.map((answer) => answer.q)
const SEARCH_STEPS = [
  'Understanding your question',
  'Searching … document chunks',
  'Ranking the most relevant passages',
  'Writing a grounded answer',
]

function displayDate(value: string | null) {
  if (!value) return 'Date unavailable'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : formatDate(value.slice(0, 10))
}

function displaySearchDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString()
}

export default function SearchPage({ initialQuery }: { initialQuery?: string }) {
  const reduceMotion = useReducedMotion()
  const [draft, setDraft] = useState('')
  const [query, setQuery] = useState('')
  const [referenceResults, setReferenceResults] = useState(false)
  const [focused, setFocused] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [hasSearched, setHasSearched] = useState(false)
  const [passages, setPassages] = useState<SearchPassage[]>([])
  const [answerExcerpts, setAnswerExcerpts] = useState<SearchAnswerExcerpt[]>([])
  const [answerPoints, setAnswerPoints] = useState<string[]>([])
  const [streamedWords, setStreamedWords] = useState(0)
  const [searchStep, setSearchStep] = useState(0)
  const [searchProgressComplete, setSearchProgressComplete] = useState(true)
  const [totalMatches, setTotalMatches] = useState(0)
  const [searchedPassages, setSearchedPassages] = useState(0)
  const [totalDocuments, setTotalDocuments] = useState(0)
  const [documentChunkCount, setDocumentChunkCount] = useState<number | null>(null)
  const [selected, setSelected] = useState<SearchPassage | null>(null)
  const [sourceFilter, setSourceFilter] = useState('all')
  const [dateFilter, setDateFilter] = useState<DateFilter>('any')
  const [showFilters, setShowFilters] = useState(false)
  const [sources, setSources] = useState<ApiSource[]>([])
  const [sourcesLoading, setSourcesLoading] = useState(true)
  const [recent, setRecent] = useState<RecentSearch[]>([])
  const [recentLoading, setRecentLoading] = useState(true)
  const [recentError, setRecentError] = useState('')
  const initialQueryHandled = useRef<string | null>(null)
  const searchStepTimer = useRef<number | null>(null)

  useEffect(() => () => {
    if (searchStepTimer.current !== null) window.clearTimeout(searchStepTimer.current)
  }, [])

  const loadRecent = useCallback(async () => {
    setRecentLoading(true)
    try {
      const result = await apiRequest<ApiList<RecentSearch>>('/api/recent-searches')
      setRecent(result.data)
      setRecentError('')
    } catch (loadError) {
      setRecentError(loadError instanceof ApiError ? loadError.message : 'Recent searches could not be loaded.')
    } finally {
      setRecentLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    setSourcesLoading(true)
    apiRequest<ApiList<ApiSource>>('/api/sources')
      .then(({ data }) => { if (active) setSources(data) })
      .catch(() => { if (active) setSources([]) })
      .finally(() => { if (active) setSourcesLoading(false) })
    apiRequest<SearchChunkCountResponse>('/api/search/chunks')
      .then(({ data }) => { if (active) setDocumentChunkCount(data.indexedChunks) })
      .catch(() => { if (active) setDocumentChunkCount(null) })
    void loadRecent()
    return () => { active = false }
  }, [loadRecent])

  const run = useCallback(async (value: string, useReferenceAnswer = false) => {
    const text = value.trim()
    if (!text) return
    if (searchStepTimer.current !== null) window.clearTimeout(searchStepTimer.current)
    setDraft(text)
    setQuery(text)
    setReferenceResults(useReferenceAnswer)
    setFocused(false)
    setHasSearched(true)
    setLoading(true)
    setSearchStep(0)
    setSearchProgressComplete(false)
    setError('')
    setPassages([])
    setAnswerExcerpts([])
    setAnswerPoints([])
    setStreamedWords(0)
    setTotalMatches(0)
    setSearchedPassages(0)
    setTotalDocuments(0)
    setSelected(null)
    if (reduceMotion) {
      setSearchStep(SEARCH_STEPS.length)
      setSearchProgressComplete(true)
    } else {
      let nextStep = 1
      const advanceStep = () => {
        setSearchStep(nextStep)
        if (nextStep >= SEARCH_STEPS.length) {
          searchStepTimer.current = window.setTimeout(() => {
            searchStepTimer.current = null
            setSearchProgressComplete(true)
          }, 450)
          return
        }
        nextStep += 1
        searchStepTimer.current = window.setTimeout(advanceStep, 450)
      }
      searchStepTimer.current = window.setTimeout(advanceStep, 450)
    }
    try {
      const result = await apiRequest<SearchResponse>('/api/search', {
        method: 'POST',
        body: JSON.stringify({ query: text, source: sourceFilter, dateRange: dateFilter, useReferenceAnswer }),
      })
      setPassages(result.data.passages)
      const validExcerpts = result.data.answer.excerpts.filter(
        (excerpt) => Boolean(result.data.passages[excerpt.passageIndex]),
      )
      setAnswerExcerpts(validExcerpts)
      setAnswerPoints(validExcerpts.map((excerpt) => excerpt.text))
      setTotalMatches(result.data.totalMatches)
      setSearchedPassages(result.data.searchedPassages)
      setTotalDocuments(result.data.totalDocuments)
      setRecent((current) => [result.data.recentSearch, ...current.filter((item) => item.key !== result.data.recentSearch.key)].slice(0, 10))
    } catch (searchError) {
      if (searchStepTimer.current !== null) window.clearTimeout(searchStepTimer.current)
      searchStepTimer.current = null
      setSearchProgressComplete(true)
      setError(searchError instanceof ApiError ? searchError.message : 'Search could not be completed. Check your connection and try again.')
    } finally {
      setLoading(false)
      void loadRecent()
    }
  }, [dateFilter, loadRecent, reduceMotion, sourceFilter])

  useEffect(() => {
    if (!initialQuery || initialQueryHandled.current === initialQuery) return
    initialQueryHandled.current = initialQuery
    void run(initialQuery)
  }, [initialQuery, run])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void run(draft)
  }
  const reset = () => {
    if (searchStepTimer.current !== null) window.clearTimeout(searchStepTimer.current)
    searchStepTimer.current = null
    setLoading(false)
    setSearchProgressComplete(true)
    setHasSearched(false)
    setQuery('')
    setReferenceResults(false)
    setDraft('')
    setPassages([])
    setAnswerExcerpts([])
    setAnswerPoints([])
    setStreamedWords(0)
    setTotalDocuments(0)
    setSelected(null)
    setError('')
  }
  const suggestions = SUGGESTIONS.filter((item) => !draft || item.toLowerCase().includes(draft.toLowerCase()))
  const referenceAnswer = referenceResults
    ? ANSWERS.find((answer) => answer.q.toLocaleLowerCase() === query.trim().toLocaleLowerCase())
    : undefined
  const filtersOn = sourceFilter !== 'all' || dateFilter !== 'any'
  const citedSources = answerExcerpts.flatMap((excerpt, index) => {
    const passage = passages[excerpt.passageIndex]
    return passage ? [{ passage, citationNumber: index + 1 }] : []
  })
  const referenceSummary = referenceAnswer === ANSWERS[0]
    ? `Across ${totalDocuments.toLocaleString()} archived engagement retrospectives, ${citedSources.length} ${citedSources.length === 1 ? 'finding comes' : 'findings come'} up again and again:`
    : referenceAnswer === ANSWERS[1]
      ? `I found ${citedSources.length} reports tagged enterprise strategy. The ${citedSources.length} most relevant are:`
      : referenceAnswer === ANSWERS[2]
        ? referenceAnswer.summary
        : referenceAnswer === ANSWERS[3]
          ? `Using your open project (operating model redesign) as the reference, ${citedSources.length} earlier records are related. In short:`
          : null
  const selectedCitationNumber = selected
    ? citedSources.find(({ passage }) => passage === selected)?.citationNumber ?? passages.indexOf(selected) + 1
    : 0
  const answerWordCount = answerPoints.reduce((count, point) => count + point.split(/\s+/).filter(Boolean).length, 0)

  useEffect(() => {
    if (loading || !searchProgressComplete || answerWordCount === 0) return
    if (reduceMotion) {
      setStreamedWords(answerWordCount)
      return
    }
    if (streamedWords >= answerWordCount) return
    const timer = window.setTimeout(() => setStreamedWords((count) => Math.min(count + 1, answerWordCount)), 20)
    return () => window.clearTimeout(timer)
  }, [answerWordCount, loading, reduceMotion, searchProgressComplete, streamedWords])

  let revealBudget = streamedWords
  const revealedAnswer = answerPoints.map((point) => {
    const words = point.split(/\s+/).filter(Boolean)
    const shown = Math.max(0, Math.min(words.length, revealBudget))
    revealBudget -= words.length
    return { text: words.slice(0, shown).join(' '), complete: shown === words.length }
  })
  const answerComplete = answerPoints.length > 0 && (reduceMotion || revealedAnswer.every(({ complete }) => complete))

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="AI Knowledge Search" subtitle="Ask a question in plain language. Every answer is grounded in your firm's documents, with sources you can open and check." />

      <Section className="relative z-20">
        <form onSubmit={submit} className="relative">
          <div className={cx('search-control flex items-center gap-2 rounded-[28px] border bg-surface p-2 pl-5 transition-shadow duration-300', focused ? 'border-brand-300 shadow-glow' : 'border-line shadow-card')}>
            <Search size={20} className="flex-none text-ink-muted" aria-hidden />
            <label htmlFor="ai-q" className="sr-only">Ask a question</label>
            <input
              id="ai-q"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setTimeout(() => setFocused(false), 150)}
              placeholder="What would you like to know from your archive?"
              autoComplete="off"
              maxLength={500}
              className="min-h-[52px] min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-ink-muted/80 sm:text-[17px]"
            />
            <button type="button" onClick={() => setShowFilters((value) => !value)} className={cx('icon-btn relative flex-none', filtersOn && 'text-brand')} aria-label="Search filters" aria-expanded={showFilters}>
              <Filter size={18} />
              {filtersOn && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-brand" />}
            </button>
            <button type="submit" disabled={loading || !draft.trim()} className="btn-primary flex-none !min-h-[48px] !px-6">
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} <span className="hidden sm:inline">Ask</span>
            </button>
          </div>

          <AnimatePresence>
            {focused && suggestions.length > 0 && (
              <motion.ul initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute inset-x-0 top-[calc(100%+8px)] rounded-2xl border border-line bg-surface p-2 shadow-lift" role="listbox" aria-label="Suggestions">
                {suggestions.map((suggestion) => (
                  <li key={suggestion}>
                    <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => { setDraft(suggestion); void run(suggestion, true) }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-ink-2 hover:bg-canvas hover:text-ink">
                      <Sparkles size={15} className="flex-none text-brand" /> <span className="flex-1">{suggestion}</span> <CornerDownLeft size={14} className="text-ink-muted" />
                    </button>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </form>

        <AnimatePresence initial={false}>
          {showFilters && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-line bg-surface px-5 py-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="label">Source</span>
                  {sourcesLoading ? <div role="status" aria-label="Loading source filters" className="flex gap-2"><Skeleton className="h-8 w-12 rounded-full" /><Skeleton className="h-8 w-20 rounded-full" /><Skeleton className="h-8 w-24 rounded-full" /></div> : <Segmented label="Source filter" size="sm" value={sourceFilter} onChange={setSourceFilter} options={[{ value: 'all', label: 'All' }, ...sources.map((source) => ({ value: source.id, label: source.name }))]} />}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="label">Indexed</span>
                  <Segmented label="Date filter" size="sm" value={dateFilter} onChange={setDateFilter} options={[{ value: 'any', label: 'Any time' }, { value: '1y', label: 'Past year' }, { value: '5y', label: 'Past 5 years' }]} />
                </div>
                {filtersOn && <button type="button" onClick={() => { setSourceFilter('all'); setDateFilter('any') }} className="ml-auto text-[13px] font-medium text-brand-600 hover:underline">Clear filters</button>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Section>

      {!hasSearched ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="p-6 lg:col-span-2" hover={false}>
            <h2 className="text-[17px] font-semibold">Suggested questions</h2>
            <p className="mt-1 text-[13px] text-ink-muted">Start with one of these, or ask your own.</p>
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {SUGGESTIONS.map((suggestion) => (
                <button key={suggestion} onClick={() => { setDraft(suggestion); void run(suggestion, true) }} className="group flex min-h-[160px] flex-col gap-4 rounded-2xl border border-line bg-surface p-4 text-left transition-colors hover:border-brand-200 hover:bg-brand-50/40">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand"><Sparkles size={15} /></span>
                  <span className="text-[15px] font-medium leading-snug text-ink">{suggestion}</span>
                  <span className="mt-auto flex items-center gap-1 text-[13px] font-medium text-brand-600 opacity-80 group-hover:opacity-100">Ask this <ArrowUpRight size={14} /></span>
                </button>
              ))}
            </div>
          </Card>
          <Card className="p-6" hover={false}>
            <h2 className="flex items-center gap-2 text-[17px] font-semibold"><History size={17} className="text-ink-muted" /> Recent searches</h2>
            {recentLoading ? <div role="status" aria-label="Loading recent searches" className="mt-4 flex flex-col gap-1">{[0, 1, 2, 3].map((item) => <div key={item} aria-hidden="true" className="flex items-start gap-3 rounded-xl px-2 py-3"><Skeleton className="mt-0.5 h-4 w-4 flex-none rounded-full" /><span className="flex flex-1 flex-col gap-2"><Skeleton className="h-3 w-full" /><Skeleton className="h-2.5 w-3/5" /></span></div>)}</div> : recentError ? <p className="mt-4 text-sm text-warn">{recentError}</p> : recent.length ? (
              <ul className="mt-4 flex flex-col">
                {recent.map((item) => (
                  <li key={item.key}>
                    <button onClick={() => { setDraft(item.query); void run(item.query) }} className="flex w-full items-start gap-3 rounded-xl px-2 py-3 text-left text-sm text-ink-2 transition-colors hover:bg-canvas hover:text-ink">
                      <Clock size={15} className="mt-0.5 flex-none text-ink-muted" />
                      <span className="min-w-0 flex-1"><span className="block">{item.query}</span><span className="mt-1 block text-xs text-ink-muted">{displaySearchDate(item.createdAt)} · {item.resultCount} matching passages</span></span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-4 text-sm text-ink-muted">No searches have been saved yet.</p>}
            <div className="mt-4 flex items-start gap-3 rounded-2xl bg-brand-50/60 p-4">
              <ShieldCheck size={18} className="mt-0.5 flex-none text-brand" />
              <p className="text-[13px] leading-relaxed text-ink-2">Answers only cite documents you already have permission to open in SharePoint or Google Drive.</p>
            </div>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
          <Card className="p-5 sm:p-7" hover={false}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="max-w-[85%] rounded-2xl rounded-br-md bg-brand px-4 py-3 text-[15px] leading-relaxed text-white">{query}</div>
              <button onClick={reset} className="btn-ghost !min-h-[36px] !px-3 text-[13px]"><RotateCcw size={14} /> New search</button>
            </div>

            {loading || (hasSearched && !searchProgressComplete && !error) ? (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="mt-8 rounded-2xl border border-line bg-surface p-5" role="status" aria-label="Searching indexed documents">
                <div className="mt-5 flex flex-col gap-3" aria-live="polite">
                  {SEARCH_STEPS.map((step, index) => (
                    <motion.div key={step} initial={{ opacity: 0, x: -6 }} animate={{ opacity: index <= searchStep ? 1 : 0.35, x: 0 }} className="flex items-center gap-3 text-sm">
                      {index < searchStep ? <motion.span initial={reduceMotion ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.28, ease }} className="flex h-5 w-5 items-center justify-center rounded-full bg-brand text-[10px] text-white">✓</motion.span> : index === searchStep ? <span className="flex h-5 w-5 items-center justify-center gap-[3px]">{[0, 1, 2].map((dot) => <motion.span key={dot} className="h-1.5 w-1.5 rounded-full bg-brand" animate={reduceMotion ? undefined : { opacity: [0.3, 1, 0.3], y: [0, -2, 0] }} transition={{ duration: 0.9, repeat: Infinity, delay: dot * 0.15 }} />)}</span> : <span className="h-5 w-5 rounded-full border-2 border-line" />}
                      <span className={index <= searchStep ? 'text-ink' : 'text-ink-muted'}>{index === 1 && documentChunkCount !== null ? `Searching ${documentChunkCount.toLocaleString('en-US')} document chunks` : step}</span>
                    </motion.div>
                  ))}
                </div>
                <div aria-hidden="true" className="mt-5 space-y-2">
                  {[92, 78, 64].map((width) => <div key={width} className="relative h-3 overflow-hidden rounded-full bg-line-soft" style={{ width: `${width}%` }}>{!reduceMotion && <motion.div className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-surface-2 to-transparent" animate={{ x: ['-100%', '300%'] }} transition={{ duration: 1.4, repeat: Infinity, ease: 'linear' }} />}</div>)}
                </div>
              </motion.div>
            ) : error ? (
              <div className="mt-6 flex gap-3 rounded-2xl border border-warn/30 bg-warn-50 p-4 text-sm text-warn" role="alert"><AlertCircle size={18} className="mt-0.5 flex-none" /><p>{error}</p></div>
            ) : totalMatches === 0 ? (
              <div className="mt-6 flex gap-3">
                <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-brand-50 text-brand"><Sparkles size={17} /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold">ArchiVault <span className="font-normal text-ink-muted">· searched demo mode</span></p>
                  <div className="mt-4 space-y-3 text-[15px] leading-relaxed text-ink-2">
                    <p>In the live product, ArchiVault searches connected SharePoint and Google Drive content for your question and cites every passage it uses.</p>
                    <p className="text-ink-muted">This showcase includes representative engagement examples. Try a suggested question below to search the indexed documents and open any sources it finds.</p>
                  </div>
                  <div className="mt-5">
                    <p className="text-xs font-semibold text-ink-muted">Try a suggested question</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {SUGGESTIONS.map((suggestion) => (
                        <button key={suggestion} type="button" onClick={() => { setDraft(suggestion); void run(suggestion) }} className="rounded-xl border border-line bg-surface px-3 py-2 text-left text-[13px] text-ink-2 transition-colors hover:border-brand-200 hover:bg-brand-50/40 hover:text-ink">
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="mt-4 text-xs text-ink-muted">{searchedPassages.toLocaleString()} stored passages searched</p>
                </div>
              </div>
            ) : (
              <>
              <div className="mt-6 flex gap-3">
                <motion.span animate={reduceMotion ? undefined : { rotate: [0, 8, -8, 0] }} transition={{ duration: 1.4 }} className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-brand-50 text-brand"><Sparkles size={17} /></motion.span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold">ArchiVault <span className="font-normal text-ink-muted">· searched {(referenceAnswer === ANSWERS[0] ? totalDocuments : searchedPassages).toLocaleString()} {referenceAnswer === ANSWERS[0] ? 'engagement retrospectives' : 'stored passages'}</span></p>
                  <div className="mt-4">
                    {referenceSummary && <p className="text-[15px] leading-[1.7] text-ink-2">{referenceSummary}</p>}
                    <ol className="mt-4 flex flex-col gap-3 pl-5 marker:font-semibold marker:text-brand text-[15px] leading-relaxed text-ink-2">
                      {answerPoints.map((point, index) => {
                        const evidence = revealedAnswer[index]
                        const excerpt = answerExcerpts[index]
                        const sourcePassage = excerpt ? passages[excerpt.passageIndex] : null
                        if (!evidence?.text) return null
                        return <li key={point} className="list-decimal pl-1 marker:font-semibold marker:text-brand">
                          <span>{evidence.text}</span>
                          {evidence.complete && sourcePassage && <button type="button" onClick={() => setSelected(sourcePassage)} className={cx('ml-1 inline-flex h-5 min-w-5 -translate-y-0.5 items-center justify-center rounded-md border px-1.5 text-[11px] font-semibold transition-colors', selected === sourcePassage ? 'border-brand bg-brand text-white' : 'border-brand-200 bg-brand-50 text-brand-600 hover:bg-brand-100')} aria-label={`Open citation ${index + 1} from ${sourcePassage.name}`}>{index + 1}</button>}
                        </li>
                      })}
                    </ol>
                    {answerWordCount > 0 && streamedWords < answerWordCount && <motion.span className="ml-1 inline-block h-4 w-[2px] bg-brand" animate={reduceMotion ? undefined : { opacity: [1, 0] }} transition={{ duration: 0.6, repeat: Infinity }} aria-hidden />}
                  </div>
                </div>
              </div>
              {answerComplete && citedSources.length > 0 && <motion.div initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease }} className="mt-6 border-t border-line-soft pt-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck size={16} className="text-ok" /> Grounded in {citedSources.length} source document{citedSources.length === 1 ? '' : 's'}</p>
                  <span className="text-xs text-ink-muted">{totalMatches} matching passage{totalMatches === 1 ? '' : 's'}</span>
                </div>
                <motion.ol variants={listVariants} initial="initial" animate="enter" className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {citedSources.map(({ passage, citationNumber }) => (
                    <motion.li key={passage.documentId + ':' + citationNumber} variants={fadeUp}>
                      <motion.button
                        type="button"
                        whileHover={reduceMotion ? undefined : { y: -2 }}
                        whileTap={reduceMotion ? undefined : { scale: 0.99 }}
                        onClick={() => setSelected(passage)}
                        className={cx('flex h-full w-full gap-3 rounded-2xl border bg-surface p-4 text-left transition-[border-color,box-shadow]', selected === passage ? 'border-brand shadow-[0_0_0_3px_rgba(47,91,234,.12)]' : 'border-line hover:border-brand-200')}
                      >
                        <span className="flex h-6 w-6 flex-none items-center justify-center rounded-md bg-brand-50 text-xs font-bold text-brand-600">{citationNumber}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block break-words text-sm font-semibold leading-snug text-ink [overflow-wrap:anywhere]">{passage.name}</span>
                          <span className="mt-1 block text-xs text-ink-muted">{passage.sourceName} · {passage.location}</span>
                          <span className="mt-2 flex items-center gap-2 text-xs font-semibold text-ok" title="Percentage of distinct query terms found in this passage">
                            <span className="h-1 w-16 overflow-hidden rounded-full bg-line-soft"><motion.span className="block h-full bg-ok" initial={reduceMotion ? false : { width: 0 }} animate={{ width: passage.relevance + '%' }} transition={{ duration: 0.8, ease }} /></span>
                            {passage.relevance}% match
                          </span>
                        </span>
                      </motion.button>
                    </motion.li>
                  ))}
                </motion.ol>
              </motion.div>}
              </>
            )}
          </Card>

          <aside className="xl:sticky xl:top-24">
            <AnimatePresence mode="wait">
              {selected ? (
                <motion.aside
                  key={selected.documentId + ':' + selected.location}
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0, transition: { duration: 0.35, ease } }}
                  exit={{ opacity: 0, x: 8, transition: { duration: 0.15 } }}
                  className="card overflow-hidden"
                  aria-label="Document preview"
                >
                  <div className="flex items-center justify-between border-b border-line-soft px-5 py-3.5">
                    <span className="eyebrow">Source {selectedCitationNumber} preview</span>
                    <button className="icon-btn -mr-2 !h-8 !w-8" onClick={() => setSelected(null)} aria-label="Close preview"><X size={16} /></button>
                  </div>
                  <div className="flex flex-col gap-5 p-5">
                    <div className="flex min-w-0 gap-3">
                      <FileBadge type={selected.type} size="lg" />
                      <div className="min-w-0">
                        <h2 className="break-words text-[15px] font-semibold leading-snug [overflow-wrap:anywhere]">{selected.name}</h2>
                        <p className="mt-1 flex items-center gap-1.5 text-[13px] text-ink-muted"><SourceIcon id={selected.source} size={18} /> {selected.sourceName}</p>
                      </div>
                    </div>
                    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px]">
                      <dt className="text-ink-muted">Location</dt><dd>{selected.location}</dd>
                      <dt className="text-ink-muted">Author</dt><dd>{selected.author || 'Unknown'}</dd>
                      <dt className="text-ink-muted">Indexed</dt><dd>{displayDate(selected.indexed)}</dd>
                      <dt className="text-ink-muted">Folder</dt><dd>{selected.folder || '—'}</dd>
                    </dl>
                    <div className="rounded-2xl border border-line bg-canvas p-4 text-[13px] leading-relaxed text-ink-2">
                      <p className="eyebrow mb-2">Cited passage</p>
                      <p className="break-words whitespace-pre-wrap [overflow-wrap:anywhere]">
                        <motion.mark
                          initial={{ backgroundSize: '0% 100%' }}
                          animate={{ backgroundSize: '100% 100%' }}
                          transition={{ duration: 0.8, delay: 0.2, ease }}
                          className="rounded bg-gradient-to-r from-brand-100 to-brand-100 bg-no-repeat px-0.5 text-ink"
                          style={{ backgroundColor: 'transparent' }}
                        >
                          ...{selected.passage}...
                        </motion.mark>
                      </p>
                    </div>
                    <Link href="/documents" className="btn-primary w-full">Open in Documents <ArrowUpRight size={16} /></Link>
                  </div>
                </motion.aside>
              ) : loading ? (
                <div role="status" aria-label="Loading document preview" className="card hidden flex-col gap-5 p-5 xl:flex"><span className="sr-only">Loading document preview</span><div className="flex items-center gap-3"><Skeleton className="h-12 w-12 rounded-xl" /><span className="flex flex-1 flex-col gap-2"><Skeleton className="h-3 w-4/5" /><Skeleton className="h-2.5 w-3/5" /></span></div><div className="grid grid-cols-[auto_1fr] gap-3"><Skeleton className="h-3 w-16" /><Skeleton className="h-3 w-24" /><Skeleton className="h-3 w-16" /><Skeleton className="h-3 w-20" /></div><div className="flex flex-col gap-2 rounded-2xl border border-line p-4"><Skeleton className="h-2.5 w-20" /><Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-4/5" /></div><Skeleton className="h-11 w-full rounded-full" /></div>
              ) : (
                <motion.div
                  key="empty"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="card hidden flex-col items-center gap-3 px-6 py-12 text-center xl:flex"
                  aria-label="Document preview"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand"><FileSearch size={22} /></span>
                  <p className="text-sm font-semibold">Document preview</p>
                  <p className="text-[13px] leading-relaxed text-ink-muted">Select a citation to see the exact passage the answer relies on.</p>
                </motion.div>
              )}
            </AnimatePresence>
          </aside>
        </div>
      )}
    </div>
  )
}
