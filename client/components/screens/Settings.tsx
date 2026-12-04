'use client'

import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Bell, Bot, Building2, Monitor, Moon, Plug, Save, Shield, Sun, User } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { AsyncButton, Card, PageHeader, Pill, Segmented, SourceIcon, Toggle, cx, useToast } from '../ui'
import { useTheme } from '../../lib/theme'
import type { ThemePref } from '../../lib/theme'
import { USER, WORKSPACE } from '../../lib/data'
import { ease, spring } from '../../lib/motion'

type Tab = 'profile' | 'workspace' | 'ai' | 'integrations' | 'notifications' | 'security'
const TABS: { id: Tab; label: string; icon: typeof User }[] = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'workspace', label: 'Workspace', icon: Building2 },
  { id: 'ai', label: 'AI Configuration', icon: Bot },
  { id: 'integrations', label: 'Integrations', icon: Plug },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'security', label: 'Security & Access', icon: Shield },
]

function Field({ id, label, children, hint }: { id: string; label: string; children: ReactNode; hint?: string }) {
  return (
    <div>
      <label htmlFor={id} className="label mb-1.5 block">{label}</label>
      {children}
      {hint && <p className="mt-1.5 text-xs text-ink-muted">{hint}</p>}
    </div>
  )
}

function Group({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <div className="border-t border-line-soft py-6 first:border-0 first:pt-0">
      <h3 className="text-[15px] font-semibold">{title}</h3>
      {desc && <p className="mt-1 text-[13px] text-ink-muted">{desc}</p>}
      <div className="mt-4">{children}</div>
    </div>
  )
}

export default function SettingsPage() {
  const toast = useToast()
  const [tab, setTab] = useState<Tab>('profile')
  const { pref, setPref } = useTheme()
  const [s, setS] = useState({
    name: USER.name, email: USER.email, title: USER.role, timezone: 'Asia/Kolkata',
    wsName: WORKSPACE.name, language: 'English',
    model: 'gpt-4o (Azure OpenAI)', temperature: 0.2, topK: 8, requireCitations: true, showConfidence: true, followUps: true,
    notifSync: true, notifFail: true, notifShare: false, digest: 'Weekly',
    sso: true, mfa: true, timeout: '8 hours', exportAllowed: false,
  })
  const set = <K extends keyof typeof s>(k: K, v: (typeof s)[K]) => setS((p) => ({ ...p, [k]: v }))
  const save = () => new Promise<void>((r) => setTimeout(() => { r(); toast('Settings saved in this browser session') }, 900))

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" subtitle="Your profile, workspace, AI behaviour and access controls." />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <Card hover={false} className="p-2 lg:sticky lg:top-24 lg:w-64 lg:flex-none">
          <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto scrollbar-none lg:flex-col">
            {TABS.map((t) => {
              const on = tab === t.id
              return (
                <button key={t.id} onClick={() => setTab(t.id)} aria-current={on ? 'page' : undefined} className={cx('relative flex min-h-[44px] flex-none items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors', on ? 'text-brand-600' : 'text-ink-2 hover:text-ink')}>
                  {on && <motion.span layoutId="settings-tab" transition={spring} className="absolute inset-0 rounded-xl bg-brand-50" />}
                  <t.icon size={17} className="relative" />
                  <span className="relative whitespace-nowrap">{t.label}</span>
                </button>
              )
            })}
          </nav>
        </Card>

        <Card hover={false} className="min-w-0 flex-1 p-6 sm:p-8">
          <AnimatePresence mode="wait">
            <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.3, ease } }} exit={{ opacity: 0, y: -6, transition: { duration: 0.15 } }}>
              {tab === 'profile' && (
                <>
                  <Group title="Profile" desc="How you appear to your team.">
                    <div className="mb-6 flex items-center gap-4">
                      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-ink text-lg font-semibold text-surface">{USER.initials}</span>
                      <button className="btn-secondary" onClick={() => toast('Photo upload is not part of this demo')}>Change photo</button>
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field id="p-name" label="Full name"><input id="p-name" className="input" value={s.name} onChange={(e) => set('name', e.target.value)} /></Field>
                      <Field id="p-email" label="Work email"><input id="p-email" type="email" className="input" value={s.email} onChange={(e) => set('email', e.target.value)} /></Field>
                      <Field id="p-title" label="Job title"><input id="p-title" className="input" value={s.title} onChange={(e) => set('title', e.target.value)} /></Field>
                      <Field id="p-tz" label="Time zone">
                        <select id="p-tz" className="select" value={s.timezone} onChange={(e) => set('timezone', e.target.value)}>
                          {['Asia/Kolkata', 'America/New_York', 'Europe/London', 'Asia/Singapore'].map((z) => <option key={z}>{z}</option>)}
                        </select>
                      </Field>
                    </div>
                  </Group>
                  <Group title="Appearance" desc="Applies right away and is remembered in this browser.">
                    <Segmented<ThemePref>
                      label="Theme"
                      value={pref}
                      onChange={setPref}
                      options={[
                        { value: 'light', label: <><Sun size={15} /> Light</> },
                        { value: 'dark', label: <><Moon size={15} /> Dark</> },
                        { value: 'system', label: <><Monitor size={15} /> System</> },
                      ]}
                    />
                  </Group>
                </>
              )}

              {tab === 'workspace' && (
                <Group title="Workspace" desc="Settings that apply to everyone in this workspace.">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field id="w-name" label="Workspace name"><input id="w-name" className="input" value={s.wsName} onChange={(e) => set('wsName', e.target.value)} /></Field>
                    <Field id="w-lang" label="Answer language">
                      <select id="w-lang" className="select" value={s.language} onChange={(e) => set('language', e.target.value)}>{['English', 'French', 'German', 'Spanish'].map((l) => <option key={l}>{l}</option>)}</select>
                    </Field>
                    <Field id="w-region" label="Data region" hint="Set when the workspace is created."><input id="w-region" className="input bg-canvas" value={WORKSPACE.region} readOnly /></Field>
                    <Field id="w-plan" label="Plan"><div className="flex min-h-[44px] items-center"><Pill tone="brand">{WORKSPACE.plan}</Pill></div></Field>
                  </div>
                </Group>
              )}

              {tab === 'ai' && (
                <>
                  <Group title="Model" desc="ArchiVault answers with Azure OpenAI and retrieves passages from a Pinecone vector index.">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field id="ai-model" label="Answer model">
                        <select id="ai-model" className="select" value={s.model} onChange={(e) => set('model', e.target.value)}>{['gpt-4o (Azure OpenAI)', 'gpt-4o-mini (Azure OpenAI)'].map((m) => <option key={m}>{m}</option>)}</select>
                      </Field>
                      <Field id="ai-k" label={`Passages retrieved per question: ${s.topK}`} hint="More passages can improve recall but slow answers.">
                        <input id="ai-k" type="range" min={3} max={20} value={s.topK} onChange={(e) => set('topK', Number(e.target.value))} className="mt-3 w-full accent-brand" />
                      </Field>
                      <Field id="ai-t" label={`Creativity: ${s.temperature.toFixed(1)}`} hint="Lower keeps answers closer to the source text.">
                        <input id="ai-t" type="range" min={0} max={1} step={0.1} value={s.temperature} onChange={(e) => set('temperature', Number(e.target.value))} className="mt-3 w-full accent-brand" />
                      </Field>
                    </div>
                  </Group>
                  <Group title="Answer behaviour">
                    <div className="divide-y divide-line-soft">
                      <Toggle checked={s.requireCitations} onChange={(v) => set('requireCitations', v)} label="Require citations" description="Only answer when supporting passages are found, and cite each one." />
                      <Toggle checked={s.showConfidence} onChange={(v) => set('showConfidence', v)} label="Show match scores" description="Display how closely each cited passage matches the question." />
                      <Toggle checked={s.followUps} onChange={(v) => set('followUps', v)} label="Suggest follow-up questions" />
                    </div>
                  </Group>
                </>
              )}

              {tab === 'integrations' && (
                <Group title="Integrations" desc="Connected sources are managed on the Data Sources page.">
                  <div className="flex flex-col gap-3">
                    {([['sharepoint', 'Microsoft SharePoint', 'Connected'], ['gdrive', 'Google Drive', 'Connected'], ['fileserver', 'Network File Servers', 'Not connected']] as const).map(([id, name, st]) => (
                      <div key={id} className="flex items-center gap-3 rounded-2xl border border-line p-4">
                        <SourceIcon id={id} size={40} />
                        <span className="flex-1 text-sm font-medium">{name}</span>
                        <Pill tone={st === 'Connected' ? 'ok' : 'neutral'} dot>{st}</Pill>
                      </div>
                    ))}
                    <Link href="/sources" className="btn-secondary mt-2 self-start">Manage data sources <ArrowRight size={16} /></Link>
                  </div>
                </Group>
              )}

              {tab === 'notifications' && (
                <Group title="Notifications" desc="Choose what ArchiVault tells you about.">
                  <div className="divide-y divide-line-soft">
                    <Toggle checked={s.notifSync} onChange={(v) => set('notifSync', v)} label="Sync completed" description="When a connected source finishes syncing." />
                    <Toggle checked={s.notifFail} onChange={(v) => set('notifFail', v)} label="Processing failures" description="When a document cannot be extracted or indexed." />
                    <Toggle checked={s.notifShare} onChange={(v) => set('notifShare', v)} label="Shared collections" description="When a teammate shares a collection with you." />
                  </div>
                  <div className="mt-4 max-w-xs">
                    <Field id="n-digest" label="Email digest">
                      <select id="n-digest" className="select" value={s.digest} onChange={(e) => set('digest', e.target.value)}>{['Off', 'Daily', 'Weekly'].map((d) => <option key={d}>{d}</option>)}</select>
                    </Field>
                  </div>
                </Group>
              )}

              {tab === 'security' && (
                <Group title="Security & Access" desc="Controls for how people sign in and what they can take out of ArchiVault.">
                  <div className="divide-y divide-line-soft">
                    <Toggle checked={s.sso} onChange={(v) => set('sso', v)} label="Single sign-on (Microsoft Entra ID)" description="Members sign in with their firm account." />
                    <Toggle checked={s.mfa} onChange={(v) => set('mfa', v)} label="Require multi-factor authentication" />
                    <Toggle checked={s.exportAllowed} onChange={(v) => set('exportAllowed', v)} label="Allow exporting answers" description="Let members copy answers with citations into other tools." />
                  </div>
                  <div className="mt-4 max-w-xs">
                    <Field id="sec-timeout" label="Session timeout">
                      <select id="sec-timeout" className="select" value={s.timeout} onChange={(e) => set('timeout', e.target.value)}>{['1 hour', '8 hours', '24 hours'].map((d) => <option key={d}>{d}</option>)}</select>
                    </Field>
                  </div>
                </Group>
              )}

              {tab !== 'integrations' && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-line-soft pt-6">
                  <p className="text-xs text-ink-muted">Demo: changes are kept only while this page is open.</p>
                  <AsyncButton onRun={save} done="Saved" icon={<Save size={16} />}>Save changes</AsyncButton>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </Card>
      </div>
    </div>
  )
}
