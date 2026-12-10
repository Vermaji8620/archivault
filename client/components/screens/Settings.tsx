'use client'

import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Bell, Bot, Building2, Loader2, Monitor, Moon, Plug, Save, Shield, Sun, User } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Card, PageHeader, Pill, Segmented, Skeleton, SourceIcon, Toggle, cx, useToast } from '../ui'
import { ApiError, apiRequest } from '../../lib/api'
import type { AuthRole } from '../../lib/api'
import type { ApiList } from '../../lib/api'
import { useTheme } from '../../lib/theme'
import type { ThemePref } from '../../lib/theme'
import { ease, spring } from '../../lib/motion'

type Tab = 'profile' | 'workspace' | 'ai' | 'integrations' | 'notifications' | 'security'
type Profile = { id: string; name: string; email: string; role: AuthRole; title: string; timezone: string }
type Workspace = { name: string; plan: string | null; region: string | null; created: string | null }
type Source = { id: string; name: string; status: string }
type Settings = {
  language: string
  ai: { model: string; temperature: number; topK: number; requireCitations: boolean; showConfidence: boolean; followUps: boolean }
  notifications: { sync: boolean; failures: boolean; shares: boolean; digest: string }
  security: { sso: boolean; mfa: boolean; timeout: string; exportAllowed: boolean }
}
type FormState = {
  name: string; email: string; title: string; timezone: string; wsName: string; language: string
  model: string; temperature: number; topK: number; requireCitations: boolean; showConfidence: boolean; followUps: boolean
  notifSync: boolean; notifFail: boolean; notifShare: boolean; digest: string
  sso: boolean; mfa: boolean; timeout: string; exportAllowed: boolean
}

const TABS: { id: Tab; label: string; icon: typeof User }[] = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'workspace', label: 'Workspace', icon: Building2 },
  { id: 'ai', label: 'AI Configuration', icon: Bot },
  { id: 'integrations', label: 'Integrations', icon: Plug },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'security', label: 'Security & Access', icon: Shield },
]

const DEFAULT_STATE: FormState = {
  name: '', email: '', title: '', timezone: 'America/New_York', wsName: '', language: 'English',
  model: 'gpt-4o (Azure OpenAI)', temperature: 0.2, topK: 8, requireCitations: true, showConfidence: true, followUps: true,
  notifSync: true, notifFail: true, notifShare: false, digest: 'Weekly',
  sso: true, mfa: true, timeout: '8 hours', exportAllowed: false,
}

function Field({ id, label, children, hint }: { id: string; label: string; children: ReactNode; hint?: string }) {
  return <div><label htmlFor={id} className="label mb-1.5 block">{label}</label>{children}{hint && <p className="mt-1.5 text-xs text-ink-muted">{hint}</p>}</div>
}

function Group({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return <div className="border-t border-line-soft py-6 first:border-0 first:pt-0"><h3 className="text-[15px] font-semibold">{title}</h3>{desc && <p className="mt-1 text-[13px] text-ink-muted">{desc}</p>}<div className="mt-4">{children}</div></div>
}

function SettingsLoading() {
  return (
    <div role="status" aria-label="Loading settings" className="flex flex-col gap-4 lg:flex-row lg:items-start">
      <Card hover={false} className="p-2 lg:sticky lg:top-24 lg:w-64 lg:flex-none"><nav aria-hidden="true" className="flex gap-1 overflow-x-auto scrollbar-none lg:flex-col">{TABS.map((item) => <div key={item.id} className="flex min-h-[44px] flex-none items-center gap-3 rounded-xl px-3.5"><Skeleton className="h-[17px] w-[17px] rounded" /><Skeleton className="h-3 w-32" /></div>)}</nav></Card>
      <Card hover={false} className="min-w-0 flex-1 p-6 sm:p-8">
        <div className="border-b border-line-soft pb-6"><Skeleton className="h-4 w-24" /><Skeleton className="mt-2 h-3 w-52" /></div>
        <div className="py-6"><div className="mb-6 flex items-center gap-4"><Skeleton className="h-16 w-16 rounded-full" /><Skeleton className="h-10 w-32 rounded-full" /></div><div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{[0, 1, 2, 3].map((field) => <div key={field} className="flex flex-col gap-2"><Skeleton className="h-3 w-20" /><Skeleton className="h-11 w-full rounded-full" /></div>)}</div></div>
        <div className="border-t border-line-soft py-6"><Skeleton className="h-4 w-24" /><Skeleton className="mt-2 h-3 w-56" /><div className="mt-4 flex flex-wrap gap-2">{[0, 1, 2].map((item) => <Skeleton key={item} className="h-10 w-24 rounded-full" />)}</div></div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-line-soft pt-6"><Skeleton className="h-3 w-64" /><Skeleton className="h-11 w-36 rounded-full" /></div>
      </Card>
    </div>
  )
}

function initials(name: string) {
  return name.split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
}

export default function SettingsPage() {
  const toast = useToast()
  const [tab, setTab] = useState<Tab>('profile')
  const { pref, setPref } = useTheme()
  const [s, setS] = useState<FormState>(DEFAULT_STATE)
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [sources, setSources] = useState<Source[]>([])
  const [loading, setLoading] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState('')
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setS((previous) => ({ ...previous, [key]: value }))

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const [profileResponse, workspaceResponse, settingsResponse, sourcesResponse] = await Promise.all([
        apiRequest<{ data: Profile }>('/api/profile'),
        apiRequest<{ data: Workspace }>('/api/workspace'),
        apiRequest<{ data: Settings }>('/api/settings'),
        apiRequest<ApiList<Source>>('/api/sources'),
      ])
      const profile = profileResponse.data
      const configuration = settingsResponse.data
      setWorkspace(workspaceResponse.data)
      setSources(sourcesResponse.data)
      setS({
        name: profile.name, email: profile.email, title: profile.title || '', timezone: profile.timezone || 'America/New_York',
        wsName: workspaceResponse.data.name, language: configuration.language,
        model: configuration.ai.model, temperature: configuration.ai.temperature, topK: configuration.ai.topK,
        requireCitations: configuration.ai.requireCitations, showConfidence: configuration.ai.showConfidence, followUps: configuration.ai.followUps,
        notifSync: configuration.notifications.sync, notifFail: configuration.notifications.failures,
        notifShare: configuration.notifications.shares, digest: configuration.notifications.digest,
        sso: configuration.security.sso, mfa: configuration.security.mfa,
        timeout: configuration.security.timeout, exportAllowed: configuration.security.exportAllowed,
      })
      setLoaded(true)
    } catch (error) {
      setLoaded(false)
      setLoadError(error instanceof ApiError ? error.message : 'Settings could not be loaded.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const save = async () => {
    setSaving(true)
    try {
      await Promise.all([
        apiRequest('/api/profile', { method: 'PATCH', body: JSON.stringify({ name: s.name, email: s.email, title: s.title, timezone: s.timezone }) }),
        apiRequest('/api/workspace', { method: 'PATCH', body: JSON.stringify({ name: s.wsName }) }),
        apiRequest('/api/settings', {
          method: 'PATCH',
          body: JSON.stringify({
            language: s.language,
            ai: { model: s.model, temperature: s.temperature, topK: s.topK, requireCitations: s.requireCitations, showConfidence: s.showConfidence, followUps: s.followUps },
            notifications: { sync: s.notifSync, failures: s.notifFail, shares: s.notifShare, digest: s.digest },
            security: { sso: s.sso, mfa: s.mfa, timeout: s.timeout, exportAllowed: s.exportAllowed },
          }),
        }),
      ])
      toast('Settings saved to your account and workspace.')
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'Settings could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" subtitle="Your profile, workspace, AI behaviour and access controls." />
      {loadError && <div className="flex items-center justify-between gap-4 rounded-2xl border border-warn/30 bg-warn-50 p-4 text-sm text-warn" role="alert"><span>{loadError}</span><button className="btn-secondary !min-h-[36px]" onClick={() => void load()}>Retry</button></div>}

      {loading ? <SettingsLoading /> : loaded ? (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          <Card className="p-2 lg:sticky lg:top-24 lg:w-64 lg:flex-none">
            <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto scrollbar-none lg:flex-col">
              {TABS.map((item) => {
                const active = tab === item.id
                return <button key={item.id} onClick={() => setTab(item.id)} aria-current={active ? 'page' : undefined} className={cx('relative flex min-h-[44px] flex-none items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors', active ? 'text-brand-600' : 'text-ink-2 hover:text-ink')}>{active && <motion.span layoutId="settings-tab" transition={spring} className="absolute inset-0 rounded-xl bg-brand-50" />}<item.icon size={17} className="relative" /><span className="relative whitespace-nowrap">{item.label}</span></button>
              })}
            </nav>
          </Card>

          <Card className="min-w-0 flex-1 p-6 sm:p-8">
            <AnimatePresence mode="wait">
              <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.3, ease } }} exit={{ opacity: 0, y: -6, transition: { duration: 0.15 } }}>
                {tab === 'profile' && <>
                  <Group title="Profile" desc="How you appear to your team.">
                    <div className="mb-6 flex items-center gap-4"><span className="flex h-16 w-16 items-center justify-center rounded-full bg-ink text-lg font-semibold text-surface">{initials(s.name)}</span><button className="btn-secondary" onClick={() => toast('Profile photo storage is not configured.')}>Change photo</button></div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field id="p-name" label="Full name"><input id="p-name" className="input" value={s.name} onChange={(event) => set('name', event.target.value)} /></Field>
                      <Field id="p-email" label="Work email"><input id="p-email" type="email" className="input" value={s.email} onChange={(event) => set('email', event.target.value)} /></Field>
                      <Field id="p-title" label="Job title"><input id="p-title" className="input" value={s.title} onChange={(event) => set('title', event.target.value)} /></Field>
                      <Field id="p-tz" label="Time zone"><select id="p-tz" className="select" value={s.timezone} onChange={(event) => set('timezone', event.target.value)}>{['Asia/Kolkata', 'America/New_York', 'Europe/London', 'Asia/Singapore'].map((zone) => <option key={zone}>{zone}</option>)}</select></Field>
                    </div>
                  </Group>
                  <Group title="Appearance" desc="Applies right away and is remembered in this browser."><Segmented<ThemePref> label="Theme" value={pref} onChange={setPref} options={[{ value: 'light', label: <><Sun size={15} /> Light</> }, { value: 'dark', label: <><Moon size={15} /> Dark</> }, { value: 'system', label: <><Monitor size={15} /> System</> }]} /></Group>
                </>}

                {tab === 'workspace' && <Group title="Workspace" desc="Settings that apply to everyone in this workspace.">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field id="w-name" label="Workspace name"><input id="w-name" className="input" value={s.wsName} onChange={(event) => set('wsName', event.target.value)} /></Field>
                    <Field id="w-lang" label="Answer language"><select id="w-lang" className="select" value={s.language} onChange={(event) => set('language', event.target.value)}>{['English', 'French', 'German', 'Spanish'].map((language) => <option key={language}>{language}</option>)}</select></Field>
                    <Field id="w-region" label="Data region" hint="Set when the workspace is created."><input id="w-region" className="input bg-canvas" value={workspace?.region || 'Unavailable'} readOnly /></Field>
                    <Field id="w-plan" label="Plan"><div className="flex min-h-[44px] items-center"><Pill tone="brand">{workspace?.plan || 'Unavailable'}</Pill></div></Field>
                  </div>
                </Group>}

                {tab === 'ai' && <>
                  <Group title="Model" desc="ArchiVault answers with Azure OpenAI and retrieves passages from a Pinecone vector index.">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field id="ai-model" label="Answer model"><select id="ai-model" className="select" value={s.model} onChange={(event) => set('model', event.target.value)}>{['gpt-4o (Azure OpenAI)', 'gpt-4o-mini (Azure OpenAI)'].map((model) => <option key={model}>{model}</option>)}</select></Field>
                      <Field id="ai-k" label={`Passages retrieved per question: ${s.topK}`} hint="More passages can improve recall but slow answers."><input id="ai-k" type="range" min={3} max={20} value={s.topK} onChange={(event) => set('topK', Number(event.target.value))} className="mt-3 w-full accent-brand" /></Field>
                      <Field id="ai-t" label={`Creativity: ${s.temperature.toFixed(1)}`} hint="Lower keeps answers closer to the source text."><input id="ai-t" type="range" min={0} max={1} step={0.1} value={s.temperature} onChange={(event) => set('temperature', Number(event.target.value))} className="mt-3 w-full accent-brand" /></Field>
                    </div>
                  </Group>
                  <Group title="Answer behaviour"><div className="divide-y divide-line-soft"><Toggle checked={s.requireCitations} onChange={(value) => set('requireCitations', value)} label="Require citations" description="Only answer when supporting passages are found, and cite each one." /><Toggle checked={s.showConfidence} onChange={(value) => set('showConfidence', value)} label="Show match scores" description="Display how closely each cited passage matches the question." /><Toggle checked={s.followUps} onChange={(value) => set('followUps', value)} label="Suggest follow-up questions" /></div></Group>
                </>}

                {tab === 'integrations' && <Group title="Integrations" desc="Connected sources are managed on the Data Sources page.">
                  <div className="flex flex-col gap-3">{sources.map((source) => <div key={source.id} className="flex items-center gap-3 rounded-2xl border border-line p-4"><SourceIcon id={source.id} size={40} /><span className="flex-1 text-sm font-medium">{source.name}</span><Pill tone={source.status === 'connected' ? 'ok' : 'neutral'} dot>{source.status === 'connected' ? 'Connected' : source.status === 'syncing' ? 'Syncing' : 'Not connected'}</Pill></div>)}{!sources.length && <p className="text-sm text-ink-muted">No source records are available.</p>}<Link href="/sources" className="btn-secondary mt-2 self-start">Manage data sources <ArrowRight size={16} /></Link></div>
                </Group>}

                {tab === 'notifications' && <Group title="Notifications" desc="Choose what ArchiVault tells you about.">
                  <div className="divide-y divide-line-soft"><Toggle checked={s.notifSync} onChange={(value) => set('notifSync', value)} label="Sync completed" description="When a connected source finishes syncing." /><Toggle checked={s.notifFail} onChange={(value) => set('notifFail', value)} label="Processing failures" description="When a document cannot be extracted or indexed." /><Toggle checked={s.notifShare} onChange={(value) => set('notifShare', value)} label="Shared collections" description="When a teammate shares a collection with you." /></div>
                  <div className="mt-4 max-w-xs"><Field id="n-digest" label="Email digest"><select id="n-digest" className="select" value={s.digest} onChange={(event) => set('digest', event.target.value)}>{['Off', 'Daily', 'Weekly'].map((digest) => <option key={digest}>{digest}</option>)}</select></Field></div>
                </Group>}

                {tab === 'security' && <Group title="Security & Access" desc="Controls for how people sign in and what they can take out of ArchiVault.">
                  <div className="divide-y divide-line-soft"><Toggle checked={s.sso} onChange={(value) => set('sso', value)} label="Single sign-on (Microsoft Entra ID)" description="Members sign in with their firm account." /><Toggle checked={s.mfa} onChange={(value) => set('mfa', value)} label="Require multi-factor authentication" /><Toggle checked={s.exportAllowed} onChange={(value) => set('exportAllowed', value)} label="Allow exporting answers" description="Let members copy answers with citations into other tools." /></div>
                  <div className="mt-4 max-w-xs"><Field id="sec-timeout" label="Session timeout"><select id="sec-timeout" className="select" value={s.timeout} onChange={(event) => set('timeout', event.target.value)}>{['1 hour', '8 hours', '24 hours'].map((timeout) => <option key={timeout}>{timeout}</option>)}</select></Field></div>
                </Group>}

                {tab !== 'integrations' && <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-line-soft pt-6"><p className="text-xs text-ink-muted">Saved profile and workspace preferences are loaded again when this page opens.</p><motion.button whileTap={{ scale: 0.97 }} type="button" onClick={() => void save()} disabled={saving} className="btn-primary disabled:opacity-60">{saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}{saving ? 'Saving…' : 'Save changes'}</motion.button></div>}
              </motion.div>
            </AnimatePresence>
          </Card>
        </div>
      ) : null}
    </div>
  )
}
