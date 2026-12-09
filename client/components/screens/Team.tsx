'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Building2, Check, MailPlus, Minus, RefreshCw, Search, Trash2, Upload, UserPlus } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Card, CardHeader, DataTag, Modal, PageHeader, Pill, Skeleton, cx, useToast } from '../ui'
import { ApiError, apiRequest } from '../../lib/api'
import type { ApiList, AuthRole } from '../../lib/api'
import { CASE_STUDY, PERMISSIONS } from '../../lib/data'
import type { Role as ReferenceRole } from '../../lib/data'
import { fadeUp, listVariants } from '../../lib/motion'

type Role = AuthRole
type Member = { id: string; invitationId?: string; name: string; email: string; role: Role; team: string; status: 'Active' | 'Invited'; last: string | null }
type CurrentUser = { id: string }
type WorkspaceInfo = { name: string; plan: string | null; region: string | null; created: string | null }
type SourceInfo = { id: string; name: string; status: string }
type ActivityEvent = { kind: 'search' | 'sync' | 'upload'; who: string; what: string; createdAt: string }

const ROLES: { value: Role; label: string }[] = [
  { value: 'admin', label: 'Admin' },
  { value: 'editor', label: 'Editor' },
  { value: 'viewer', label: 'Viewer' },
]
const ACT_ICON = { search: Search, sync: RefreshCw, upload: Upload }
const PERMISSION_ROLE: Record<Role, ReferenceRole> = { admin: 'Admin', editor: 'Editor', viewer: 'Viewer' }

function displayName(name: string) {
  return name.replace(/_/g, ' ').replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
}

function initials(name: string) {
  return displayName(name).split(/\s+/).filter(Boolean).map((part) => part[0]).slice(0, 2).join('').toUpperCase()
}

function readableDate(value: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString()
}

function TeamLoading() {
  return (
    <div role="status" aria-label="Loading workspace and team" className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card hover={false} className="flex flex-col gap-5 p-6">
          <div className="flex items-center gap-3.5"><Skeleton className="h-12 w-12 rounded-2xl" /><div className="flex flex-col gap-2"><Skeleton className="h-4 w-36" /><Skeleton className="h-3 w-28" /></div></div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-3 text-sm">{['Plan', 'Members', 'Data region', 'Created', 'Sources'].map((label) => <div key={label} className="contents"><dt className="text-ink-muted">{label}</dt><dd><Skeleton className="h-4 w-28" /></dd></div>)}</dl>
          <div className="rounded-2xl bg-canvas p-4"><Skeleton className="h-3 w-32" /><Skeleton className="mt-3 h-3 w-full" /><Skeleton className="mt-2 h-3 w-4/5" /></div>
        </Card>
        <Card hover={false} className="flex flex-col gap-5 p-6 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex flex-col gap-2"><h2 className="text-[17px] font-semibold">Team members</h2><Skeleton className="h-3 w-32" /></div><Skeleton className="h-10 w-full rounded-full sm:w-56" /></div>
          <div className="overflow-x-auto"><table aria-hidden="true" className="w-full min-w-[620px] text-sm"><thead><tr className="text-left text-xs text-ink-muted">{['Member', 'Team', 'Role', 'Last active', ''].map((heading, index) => <th key={index} className="pb-3 font-semibold">{heading}</th>)}</tr></thead><tbody>{[0, 1, 2, 3, 4].map((row) => <tr key={row} className="border-t border-line-soft"><td className="py-3 pr-3"><div className="flex items-center gap-3"><Skeleton className="h-9 w-9 flex-none rounded-full" /><span className="flex flex-1 flex-col gap-2"><Skeleton className="h-3 w-32" /><Skeleton className="h-2.5 w-40" /></span></div></td><td className="py-3 pr-3"><Skeleton className="h-3 w-28" /></td><td className="py-3 pr-3"><Skeleton className="h-9 w-[120px] rounded-full" /></td><td className="py-3 pr-3"><Skeleton className="h-3 w-20" /></td><td className="py-3"><Skeleton className="ml-auto h-9 w-9 rounded-full" /></td></tr>)}</tbody></table></div>
        </Card>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card hover={false} className="flex flex-col gap-5 p-6 lg:col-span-3"><CardHeader title="Roles and permissions" subtitle="What each role can do in this workspace" /><div className="flex flex-col gap-4">{[0, 1, 2, 3, 4, 5].map((row) => <div key={row} className="flex items-center justify-between border-t border-line-soft pt-3"><Skeleton className="h-3 w-44" /><div className="flex gap-6">{[0, 1, 2].map((cell) => <Skeleton key={cell} className="h-6 w-6 rounded-full" />)}</div></div>)}</div></Card>
        <Card hover={false} className="flex flex-col gap-5 p-6 lg:col-span-2"><CardHeader title="Activity history" subtitle="Recent workspace events" /><div className="flex flex-col gap-5">{[0, 1, 2, 3].map((row) => <div key={row} className="flex gap-3"><Skeleton className="h-9 w-9 flex-none rounded-full" /><span className="flex flex-1 flex-col gap-2 pt-1"><Skeleton className="h-3 w-full" /><Skeleton className="h-2.5 w-20" /></span></div>)}</div></Card>
      </div>
    </div>
  )
}

export default function Team() {
  const toast = useToast()
  const [members, setMembers] = useState<Member[]>([])
  const [currentUserId, setCurrentUserId] = useState('')
  const [workspace, setWorkspace] = useState<WorkspaceInfo | null>(null)
  const [sources, setSources] = useState<SourceInfo[]>([])
  const [activity, setActivity] = useState<ActivityEvent[]>([])
  const [inviteOpen, setInviteOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('viewer')
  const [filter, setFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [teamResponse, workspaceResponse, activityResponse, sourceResponse, currentUserResponse] = await Promise.all([
        apiRequest<ApiList<Member>>('/api/team'),
        apiRequest<{ data: WorkspaceInfo }>('/api/workspace'),
        apiRequest<ApiList<ActivityEvent>>('/api/activity'),
        apiRequest<ApiList<SourceInfo>>('/api/sources'),
        apiRequest<{ user: CurrentUser }>('/api/auth/me'),
      ])
      setMembers(teamResponse.data)
      setCurrentUserId(currentUserResponse.user.id)
      setWorkspace(workspaceResponse.data)
      setActivity(activityResponse.data)
      setSources(sourceResponse.data)
    } catch (loadError) {
      setError(loadError instanceof ApiError ? loadError.message : 'Workspace information could not be loaded.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void loadData() }, [loadData])

  const invite = async (event: FormEvent) => {
    event.preventDefault()
    const value = email.trim()
    if (!/^\S+@\S+\.\S+$/.test(value)) return
    setSaving(true)
    try {
      await apiRequest('/api/team/invitations', { method: 'POST', body: JSON.stringify({ email: value, role }) })
      setInviteOpen(false)
      setEmail('')
      await loadData()
      toast('Invitation saved. No email was sent.')
    } catch (saveError) {
      toast(saveError instanceof ApiError ? saveError.message : 'The invitation could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  const updateRole = async (member: Member, nextRole: Role) => {
    if (member.status === 'Invited' && member.invitationId) {
      setSaving(true)
      try {
        await apiRequest(`/api/team/invitations/${encodeURIComponent(member.invitationId)}`, { method: 'PATCH', body: JSON.stringify({ role: nextRole }) })
        await loadData()
      } catch (saveError) {
        toast(saveError instanceof ApiError ? saveError.message : 'The role could not be updated.')
      } finally {
        setSaving(false)
      }
      return
    }
    setSaving(true)
    try {
      await apiRequest(`/api/team/${encodeURIComponent(member.id)}`, { method: 'PATCH', body: JSON.stringify({ role: nextRole }) })
      await loadData()
      toast(`${member.name}'s role label was updated.`)
    } catch (saveError) {
      toast(saveError instanceof ApiError ? saveError.message : 'The role could not be updated.')
    } finally {
      setSaving(false)
    }
  }

  const removeMember = async (member: Member) => {
    setSaving(true)
    try {
      const route = member.status === 'Invited' && member.invitationId
        ? `/api/team/invitations/${encodeURIComponent(member.invitationId)}`
        : `/api/team/${encodeURIComponent(member.id)}`
      await apiRequest(route, { method: 'DELETE' })
      await loadData()
      toast(member.status === 'Invited' ? 'Pending invitation removed.' : 'Workspace access removed.')
    } catch (saveError) {
      toast(saveError instanceof ApiError ? saveError.message : 'The team record could not be removed.')
    } finally {
      setSaving(false)
    }
  }

  const shown = members.filter((member) => !filter || (member.name + member.email + member.team).toLowerCase().includes(filter.toLowerCase()))
  const activeCount = members.filter((member) => member.status === 'Active').length
  const invitedCount = members.filter((member) => member.status === 'Invited').length
  const connectedSources = sources.filter((source) => source.status === 'connected').map((source) => source.name)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Team & Workspace"
        subtitle="Manage who can search your firm's knowledge, and what each person can change."
        actions={<motion.button whileTap={{ scale: 0.97 }} className="btn-primary" onClick={() => setInviteOpen(true)}><MailPlus size={16} /> Invite team member</motion.button>}
      />

      {error && <div className="flex items-center justify-between gap-4 rounded-2xl border border-warn/30 bg-warn-50 p-4 text-sm text-warn" role="alert"><span>{error}</span><button className="btn-secondary !min-h-[36px]" onClick={() => void loadData()}><RefreshCw size={14} /> Retry</button></div>}

      {loading ? <TeamLoading /> : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="flex flex-col gap-5 p-6">
              <div className="flex items-center gap-3.5">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-white"><Building2 size={22} /></span>
                <div><h2 className="text-[17px] font-semibold">{workspace?.name || 'Workspace unavailable'}</h2><p className="text-[13px] text-ink-muted">Workspace details</p></div>
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-3 text-sm">
                <dt className="text-ink-muted">Plan</dt><dd><Pill tone="brand">{workspace?.plan || 'Unavailable'}</Pill></dd>
                <dt className="text-ink-muted">Members</dt><dd className="font-medium">{members.length}</dd>
                <dt className="text-ink-muted">Data region</dt><dd className="font-medium">{workspace?.region || 'Unavailable'}</dd>
                <dt className="text-ink-muted">Created</dt><dd className="font-medium">{workspace?.created || 'Unavailable'}</dd>
                <dt className="text-ink-muted">Sources</dt><dd className="font-medium">{connectedSources.length ? connectedSources.join(', ') : 'None connected'}</dd>
              </dl>
              <div className="rounded-2xl bg-canvas p-4 text-[13px] leading-relaxed text-ink-2">
                <span className="mb-1 flex items-center gap-2 font-semibold text-ink">Pilot program <DataTag kind="case" /></span>
                ArchiVault currently has {CASE_STUDY.pilotCustomers} paying pilot customers. This is case-study information, not a count of this workspace's customers.
              </div>
            </Card>

            <Card className="flex flex-col gap-5 p-6 lg:col-span-2">
              <CardHeader title="Team members" subtitle={`${activeCount} active, ${invitedCount} invited`} right={
                <div className="relative w-full sm:w-56">
                  <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
                  <label htmlFor="mem-q" className="sr-only">Filter members</label>
                  <input id="mem-q" className="input !min-h-[40px] pl-9" placeholder="Filter members" value={filter} onChange={(event) => setFilter(event.target.value)} />
                </div>
              } />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-sm">
                  <thead><tr className="text-left text-xs text-ink-muted"><th className="pb-3 font-semibold">Member</th><th className="pb-3 font-semibold">Team</th><th className="pb-3 font-semibold">Role</th><th className="pb-3 font-semibold">Last active</th><th className="pb-3" /></tr></thead>
                  <motion.tbody variants={listVariants} initial="initial" animate="enter">
                    <AnimatePresence initial={false}>
                      {shown.map((member) => (
                        <motion.tr key={member.id} layout variants={fadeUp} initial="initial" animate="enter" exit={{ opacity: 0, x: -10 }} className="border-t border-line-soft">
                          <td className="py-3 pr-3"><div className="flex items-center gap-3"><span className={cx('flex h-9 w-9 flex-none items-center justify-center rounded-full text-xs font-semibold', member.status === 'Invited' ? 'border border-dashed border-brand-300 text-brand-600' : 'bg-brand-50 text-brand-600')}>{initials(member.name)}</span><span className="min-w-0"><span className="flex items-center gap-2 font-medium">{displayName(member.name)}{member.status === 'Invited' && <Pill tone="amber" className="!py-0.5 !text-[11px]">Invited</Pill>}</span><span className="block truncate text-xs text-ink-muted">{member.email}</span></span></div></td>
                          <td className="py-3 pr-3 text-ink-2">{member.team?.trim() || 'Unassigned'}</td>
                          <td className="py-3 pr-3"><label htmlFor={'role-' + member.id} className="sr-only">Role for {member.name}</label><select id={'role-' + member.id} disabled={saving} className="select !min-h-[36px] !w-[120px] !py-0 !text-[13px]" value={member.role} onChange={(event) => void updateRole(member, event.target.value as Role)}>{ROLES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></td>
                          <td className="whitespace-nowrap py-3 pr-3 text-ink-2">{member.status === 'Active' && member.id === currentUserId ? 'Now' : readableDate(member.last)}</td>
                          <td className="py-3 text-right">{!(member.status === 'Active' && member.id === currentUserId) && <button disabled={saving} className="icon-btn hover:!bg-warn-50 hover:!text-warn disabled:opacity-50" aria-label={member.status === 'Invited' ? `Remove invitation for ${member.email}` : `Remove ${member.name}`} onClick={() => void removeMember(member)}><Trash2 size={16} /></button>}</td>
                        </motion.tr>
                      ))}
                    </AnimatePresence>
                  </motion.tbody>
                </table>
                {!shown.length && <p className="py-8 text-center text-sm text-ink-muted">No workspace members match this filter.</p>}
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
            <Card className="flex flex-col gap-5 p-6 lg:col-span-3">
              <CardHeader title="Roles and permissions" subtitle="What each role can do in this workspace" />
              <div className="overflow-x-auto"><table className="w-full min-w-[480px] text-sm">
                <thead><tr className="text-left text-xs text-ink-muted"><th className="pb-3 font-semibold">Permission</th>{ROLES.map((item) => <th key={item.value} className="pb-3 text-center font-semibold">{item.label}</th>)}</tr></thead>
                <tbody>{PERMISSIONS.map((permission) => <tr key={permission.label} className="border-t border-line-soft"><td className="py-3 pr-4 text-ink-2">{permission.label}</td>{ROLES.map((item) => <td key={item.value} className="py-3 text-center">{permission.roles[PERMISSION_ROLE[item.value]] ? <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand-50 text-brand" aria-label="Available"><Check size={14} strokeWidth={2.6} /></span> : <span className="inline-flex h-6 w-6 items-center justify-center rounded-full text-ink-muted/60" aria-label="Not available"><Minus size={14} /> </span>}</td>)}</tr>)}</tbody>
              </table></div>
            </Card>

            <Card className="flex flex-col gap-5 p-6 lg:col-span-2">
              <CardHeader title="Activity history" subtitle="Recent workspace events" />
              {activity.length ? <motion.ol variants={listVariants} initial="initial" animate="enter" className="relative flex flex-col gap-5 before:absolute before:bottom-2 before:left-[17px] before:top-2 before:w-px before:bg-line">
                {activity.map((event, index) => {
                  const Icon = ACT_ICON[event.kind] || UserPlus
                  return <motion.li key={`${event.kind}-${event.createdAt}-${index}`} variants={fadeUp} className="relative flex gap-3"><span className="relative flex h-9 w-9 flex-none items-center justify-center rounded-full border border-line bg-surface text-brand"><Icon size={15} /></span><div className="min-w-0 pt-1"><p className="break-words text-sm leading-snug text-ink-2"><span className="font-semibold text-ink">{displayName(event.who)}</span> {event.what}</p><p className="mt-0.5 text-xs text-ink-muted">{readableDate(event.createdAt)}</p></div></motion.li>
                })}
              </motion.ol> : <div className="py-8 text-center text-sm text-ink-muted">No recorded workspace activity is available yet.</div>}
            </Card>
          </div>
        </>
      )}

      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite a team member">
        <form onSubmit={invite} className="flex flex-col gap-5">
          <div><label htmlFor="inv-email" className="label mb-1.5 block">Work email</label><input id="inv-email" type="email" required className="input" placeholder="name@firm.com" value={email} onChange={(event) => setEmail(event.target.value)} autoFocus /></div>
          <div><p className="label mb-1.5">Role</p><div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Role">
            {ROLES.map((option) => <button type="button" key={option.value} role="radio" aria-checked={role === option.value} onClick={() => setRole(option.value)} className={cx('rounded-2xl border p-3 text-left text-sm transition-colors', role === option.value ? 'border-brand bg-brand-50 text-brand-600' : 'border-line hover:border-brand-200')}><span className="block font-semibold">{option.label}</span><span className="mt-0.5 block text-xs text-ink-muted">{option.value === 'admin' ? 'Full control' : option.value === 'editor' ? 'Upload & curate' : 'Search & read'}</span></button>)}
          </div></div>
          <p className="text-xs text-ink-muted">All authenticated workspace members can use the available features regardless of this label.</p>
          <div className="flex gap-3"><button type="button" className="btn-secondary flex-1" onClick={() => setInviteOpen(false)}>Cancel</button><motion.button whileTap={{ scale: 0.97 }} type="submit" disabled={saving} className="btn-primary flex-1"><MailPlus size={16} /> {saving ? 'Saving…' : 'Add invite'}</motion.button></div>
        </form>
      </Modal>
    </div>
  )
}
