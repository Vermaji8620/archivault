'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Building2, Check, FolderPlus, MailPlus, Minus, RefreshCw, Search, Trash2, Upload, UserPlus } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Card, CardHeader, DataTag, Modal, PageHeader, Pill, cx, useToast } from '../ui'
import { ACTIVITY, CASE_STUDY, MEMBERS, PERMISSIONS, WORKSPACE } from '../../lib/data'
import type { Member, Role } from '../../lib/data'
import { fadeUp, listVariants } from '../../lib/motion'

const ROLES: Role[] = ['Admin', 'Editor', 'Viewer']
const ACT_ICON = { search: Search, sync: RefreshCw, upload: Upload, member: UserPlus, collection: FolderPlus }

function initials(n: string) {
  return n.split(' ').map((p) => p[0]).slice(0, 2).join('')
}

export default function Team() {
  const toast = useToast()
  const [members, setMembers] = useState<Member[]>(MEMBERS)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('Viewer')
  const [filter, setFilter] = useState('')

  const invite = (e: FormEvent) => {
    e.preventDefault()
    const v = email.trim()
    if (!/^\S+@\S+\.\S+$/.test(v)) return
    const name = v.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    setMembers((m) => [...m, { id: 'm' + Date.now(), name, email: v, role, team: '—', status: 'Invited', last: '—' }])
    setInviteOpen(false)
    setEmail('')
    toast(`Invitation ready for ${v} (demo, not sent)`)
  }

  const shown = members.filter((m) => !filter || (m.name + m.email + m.team).toLowerCase().includes(filter.toLowerCase()))

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Team & Workspace"
        subtitle="Manage who can search your firm's knowledge, and what each person can change."
        actions={<motion.button whileTap={{ scale: 0.97 }} className="btn-primary" onClick={() => setInviteOpen(true)}><MailPlus size={16} /> Invite team member</motion.button>}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="flex flex-col gap-5 p-6">
          <div className="flex items-center gap-3.5">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-white"><Building2 size={22} /></span>
            <div>
              <h2 className="text-[17px] font-semibold">{WORKSPACE.name}</h2>
              <p className="text-[13px] text-ink-muted">Sample workspace</p>
            </div>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-3 text-sm">
            <dt className="text-ink-muted">Plan</dt><dd><Pill tone="brand">{WORKSPACE.plan}</Pill></dd>
            <dt className="text-ink-muted">Members</dt><dd className="font-medium">{members.length}</dd>
            <dt className="text-ink-muted">Data region</dt><dd className="font-medium">{WORKSPACE.region}</dd>
            <dt className="text-ink-muted">Created</dt><dd className="font-medium">{WORKSPACE.created}</dd>
            <dt className="text-ink-muted">Sources</dt><dd className="font-medium">SharePoint, Google Drive</dd>
          </dl>
          <div className="rounded-2xl bg-canvas p-4 text-[13px] leading-relaxed text-ink-2">
            <span className="mb-1 flex items-center gap-2 font-semibold text-ink">Pilot program <DataTag kind="case" /></span>
            ArchiVault currently has {CASE_STUDY.pilotCustomers} paying pilot customers. This workspace is a sample, not one of them.
          </div>
        </Card>

        <Card className="flex flex-col gap-5 p-6 lg:col-span-2">
          <CardHeader title="Team members" subtitle={`${members.filter((m) => m.status === 'Active').length} active, ${members.filter((m) => m.status === 'Invited').length} invited · sample people`} right={
            <div className="relative w-full sm:w-56">
              <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
              <label htmlFor="mem-q" className="sr-only">Filter members</label>
              <input id="mem-q" className="input !min-h-[40px] pl-9" placeholder="Filter members" value={filter} onChange={(e) => setFilter(e.target.value)} />
            </div>
          } />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-sm">
              <thead><tr className="text-left text-xs text-ink-muted"><th className="pb-3 font-semibold">Member</th><th className="pb-3 font-semibold">Team</th><th className="pb-3 font-semibold">Role</th><th className="pb-3 font-semibold">Last active</th><th className="pb-3" /></tr></thead>
              <motion.tbody variants={listVariants} initial="initial" animate="enter">
                <AnimatePresence initial={false}>
                  {shown.map((m) => (
                    <motion.tr key={m.id} layout variants={fadeUp} initial="initial" animate="enter" exit={{ opacity: 0, x: -10 }} className="border-t border-line-soft">
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-3">
                          <span className={cx('flex h-9 w-9 flex-none items-center justify-center rounded-full text-xs font-semibold', m.status === 'Invited' ? 'border border-dashed border-brand-300 text-brand-600' : 'bg-brand-50 text-brand-600')}>{initials(m.name)}</span>
                          <span className="min-w-0">
                            <span className="flex items-center gap-2 font-medium">{m.name}{m.status === 'Invited' && <Pill tone="amber" className="!py-0.5 !text-[11px]">Invited</Pill>}</span>
                            <span className="block truncate text-xs text-ink-muted">{m.email}</span>
                          </span>
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-ink-2">{m.team}</td>
                      <td className="py-3 pr-3">
                        <label htmlFor={'role-' + m.id} className="sr-only">Role for {m.name}</label>
                        <select id={'role-' + m.id} className="select !min-h-[36px] !w-[120px] !py-0 !text-[13px]" value={m.role} disabled={m.id === 'm1'} onChange={(e) => { const r = e.target.value as Role; setMembers((all) => all.map((x) => (x.id === m.id ? { ...x, role: r } : x))); toast(`${m.name} is now ${r === 'Admin' ? 'an' : 'a'} ${r}`) }}>
                          {ROLES.map((r) => <option key={r}>{r}</option>)}
                        </select>
                      </td>
                      <td className="whitespace-nowrap py-3 pr-3 text-ink-2">{m.last}</td>
                      <td className="py-3 text-right">
                        {m.id !== 'm1' && (
                          <button className="icon-btn hover:!bg-warn-50 hover:!text-warn" aria-label={`Remove ${m.name}`} onClick={() => { setMembers((all) => all.filter((x) => x.id !== m.id)); toast(`${m.name} removed`) }}><Trash2 size={16} /></button>
                        )}
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </motion.tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card className="flex flex-col gap-5 p-6 lg:col-span-3">
          <CardHeader title="Roles and permissions" subtitle="What each role can do in this workspace" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead><tr className="text-left text-xs text-ink-muted"><th className="pb-3 font-semibold">Permission</th>{ROLES.map((r) => <th key={r} className="pb-3 text-center font-semibold">{r}</th>)}</tr></thead>
              <tbody>
                {PERMISSIONS.map((p) => (
                  <tr key={p.label} className="border-t border-line-soft">
                    <td className="py-3 pr-4 text-ink-2">{p.label}</td>
                    {ROLES.map((r) => (
                      <td key={r} className="py-3 text-center">
                        {p.roles[r] ? (
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand-50 text-brand" aria-label="Allowed"><Check size={14} strokeWidth={2.6} /></span>
                        ) : (
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full text-ink-muted/60" aria-label="Not allowed"><Minus size={14} /></span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="flex flex-col gap-5 p-6 lg:col-span-2">
          <CardHeader title="Activity history" subtitle="Recent workspace events · sample" />
          <motion.ol variants={listVariants} className="relative flex flex-col gap-5 before:absolute before:bottom-2 before:left-[17px] before:top-2 before:w-px before:bg-line">
            {ACTIVITY.map((a, i) => {
              const Icon = ACT_ICON[a.kind]
              return (
                <motion.li key={i} variants={fadeUp} className="relative flex gap-3">
                  <span className="relative flex h-9 w-9 flex-none items-center justify-center rounded-full border border-line bg-surface text-brand"><Icon size={15} /></span>
                  <div className="pt-1">
                    <p className="text-sm leading-snug text-ink-2"><span className="font-semibold text-ink">{a.who}</span> {a.what}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">{a.when}</p>
                  </div>
                </motion.li>
              )
            })}
          </motion.ol>
        </Card>
      </div>

      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite a team member">
        <form onSubmit={invite} className="flex flex-col gap-4">
          <div>
            <label htmlFor="inv-email" className="label mb-1.5 block">Work email</label>
            <input id="inv-email" type="email" required className="input" placeholder="name@firm.com" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          </div>
          <div>
            <p className="label mb-1.5">Role</p>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Role">
              {ROLES.map((r) => (
                <button type="button" key={r} role="radio" aria-checked={role === r} onClick={() => setRole(r)} className={cx('rounded-2xl border p-3 text-left text-sm transition-colors', role === r ? 'border-brand bg-brand-50 text-brand-600' : 'border-line hover:border-brand-200')}>
                  <span className="block font-semibold">{r}</span>
                  <span className="mt-0.5 block text-xs text-ink-muted">{r === 'Admin' ? 'Full control' : r === 'Editor' ? 'Upload & curate' : 'Search & read'}</span>
                </button>
              ))}
            </div>
          </div>
          <p className="text-xs text-ink-muted">Demo only: the member is added to this list, but no email is sent.</p>
          <div className="flex gap-3">
            <button type="button" className="btn-secondary flex-1" onClick={() => setInviteOpen(false)}>Cancel</button>
            <motion.button whileTap={{ scale: 0.97 }} type="submit" className="btn-primary flex-1"><MailPlus size={16} /> Add invite</motion.button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
