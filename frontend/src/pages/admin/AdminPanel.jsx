import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'

// ✅ FIXED: removed unused INPUT constant

const TABS = [
  { key: 'overview',  label: '📊 Overview' },
  { key: 'items',     label: '📦 All Items' },
  { key: 'lost',      label: '🔍 Lost Reports' },
  // ✅ FIXED: was 'claims' / '📋 All Claims' — now 'interests' / '📋 Interests'
  { key: 'interests', label: '📋 Interests' },
  { key: 'users',     label: '👤 Users' },
]

export default function AdminPanel() {
  const navigate = useNavigate()
  const { user, profile, loading: authLoading } = useAuth()
  const [tab, setTab] = useState('overview')

  // Redirect non-admins
  useEffect(() => {
    if (!authLoading && profile && profile.role !== 'admin') {
      navigate('/')
    }
  }, [profile, authLoading])

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: '#F4F7FB' }}>
        <p className="text-sm" style={{ color: '#9CA3AF' }}>Loading…</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#F4F7FB' }}>
      {/* Header */}
      <div className="bg-white border-b" style={{ borderColor: '#DCE8F7' }}>
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4">
          <h1 className="text-lg font-bold" style={{ color: '#1A2C45', fontFamily: "'Lora','Georgia',serif" }}>
            Admin Panel
          </h1>
          <p className="text-xs mt-0.5" style={{ color: '#9CA3AF' }}>NITJ Lost &amp; Found — Management Console</p>
        </div>
        {/* Tab bar */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex gap-1 overflow-x-auto pb-px">
          {TABS.map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className="whitespace-nowrap text-sm px-3 py-2 border-b-2 transition-colors"
              style={tab === t.key
                ? { borderColor: '#1565A7', color: '#1565A7', fontWeight: 600 }
                : { borderColor: 'transparent', color: '#6B7280' }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
        {tab === 'overview'  && <OverviewTab />}
        {tab === 'items'     && <ItemsTab navigate={navigate} />}
        {tab === 'lost'      && <LostReportsTab navigate={navigate} />}
        {tab === 'interests' && <InterestsTab />}
        {tab === 'users'     && <UsersTab />}
      </div>
    </div>
  )
}

/* ─── OVERVIEW ───────────────────────────────────────────────── */
function OverviewTab() {
  const [stats, setStats] = useState(null)

  useEffect(() => { loadStats() }, [])

  async function loadStats() {
    const [
      { count: totalFound },
      { count: activeFound },
      { count: totalLost },
      { count: openLost },
      { count: totalInterests },
      { count: pendingInterests },
      { count: totalUsers },
    ] = await Promise.all([
      supabase.from('found_items').select('*', { count: 'exact', head: true }),
      supabase.from('found_items').select('*', { count: 'exact', head: true }).eq('status', 'active'),
      supabase.from('lost_reports').select('*', { count: 'exact', head: true }),
      supabase.from('lost_reports').select('*', { count: 'exact', head: true }).eq('status', 'open'),
      supabase.from('interests').select('*', { count: 'exact', head: true }),
      supabase.from('interests').select('*', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('users').select('*', { count: 'exact', head: true }),
    ])

    setStats({ totalFound, activeFound, totalLost, openLost, totalInterests, pendingInterests, totalUsers })
  }

  if (!stats) return <Spinner />

  const cards = [
    { label: 'Found Items', value: stats.totalFound, sub: `${stats.activeFound} active`, color: '#059669' },
    { label: 'Lost Reports', value: stats.totalLost, sub: `${stats.openLost} open`, color: '#C2410C' },
    { label: 'Interests', value: stats.totalInterests, sub: `${stats.pendingInterests} pending`, color: '#D97706' },
    { label: 'Registered Users', value: stats.totalUsers, sub: 'students + staff', color: '#1565A7' },
  ]

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {cards.map(c => (
        <div key={c.label} className="bg-white rounded-2xl border p-4" style={{ borderColor: '#DCE8F7' }}>
          <p className="text-2xl font-bold" style={{ color: c.color }}>{c.value ?? '—'}</p>
          <p className="text-sm font-medium mt-0.5" style={{ color: '#1A2C45' }}>{c.label}</p>
          <p className="text-xs mt-0.5" style={{ color: '#9CA3AF' }}>{c.sub}</p>
        </div>
      ))}
    </div>
  )
}

/* ─── ALL ITEMS (found_items) ────────────────────────────────── */
function ItemsTab({ navigate }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('all')
  const [deleteError, setDeleteError] = useState('')

  useEffect(() => { loadItems() }, [statusFilter])

  async function loadItems() {
    setLoading(true)
    let q = supabase
      .from('found_items')
      .select('*, users!reported_by(name, email, department)')
      .order('created_at', { ascending: false })

    if (statusFilter !== 'all') q = q.eq('status', statusFilter)

    const { data, error } = await q
    if (error) console.error('AdminPanel items error:', error)
    setItems(data || [])
    setLoading(false)
  }

  async function handleDelete(id) {
    setDeleteError('')
    // ✅ FIXED: clean up photo from storage before deleting DB row
    const item = items.find(i => i.id === id)
    if (item?.image_url) {
      const path = item.image_url.split('/found-items/')[1]
      if (path) {
        // Best-effort: log if storage delete fails but don't block the DB delete
        const { error: storageErr } = await supabase.storage.from('found-items').remove([path])
        if (storageErr) console.warn('Storage cleanup failed:', storageErr.message)
      }
    }
    const { error } = await supabase.from('found_items').delete().eq('id', id)
    if (error) {
      setDeleteError('Delete failed — ' + error.message)
    } else {
      setItems(prev => prev.filter(i => i.id !== id))
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2 items-center flex-wrap">
        <label className="text-xs font-medium" style={{ color: '#6B7280' }}>Status:</label>
        {['all', 'active', 'in_custody', 'claimed', 'closed', 'escalated'].map(s => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className="text-xs px-3 py-1.5 rounded-full border transition-all"
            style={statusFilter === s
              ? { backgroundColor: '#1565A7', color: '#fff', borderColor: '#1565A7' }
              : { backgroundColor: '#fff', color: '#374151', borderColor: '#DCE8F7' }}
          >
            {s === 'all' ? 'All' : s.replace('_', ' ')}
          </button>
        ))}
      </div>

      {deleteError && (
        <div className="rounded-xl px-4 py-2.5 text-xs" style={{ backgroundColor: '#FEF2F2', border: '1px solid #FCA5A5', color: '#DC2626' }}>
          {deleteError}
        </div>
      )}

      {loading ? <Spinner /> : items.length === 0 ? (
        <p className="text-sm text-center py-8" style={{ color: '#9CA3AF' }}>No items found.</p>
      ) : (
        <div className="space-y-2">
          {items.map(item => (
            <div
              key={item.id}
              className="bg-white rounded-2xl border p-4 flex items-start justify-between gap-3"
              style={{ borderColor: '#DCE8F7' }}
            >
              <div className="flex-1 min-w-0 cursor-pointer" onClick={() => navigate(`/item/${item.id}`)}>
                <div className="flex flex-wrap gap-1.5 mb-1">
                  <StatusChip status={item.status} />
                  <span className="text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: '#F4F7FB', color: '#374151' }}>
                    {item.category}
                  </span>
                </div>
                <p className="font-semibold text-sm" style={{ color: '#1A2C45' }}>{item.title}</p>
                <p className="text-xs mt-0.5" style={{ color: '#9CA3AF' }}>
                  📍 {item.location} · {new Date(item.created_at).toLocaleDateString('en-IN')}
                </p>
                {item.users && (
                  <p className="text-xs mt-0.5" style={{ color: '#6B7280' }}>
                    Reporter: {item.users.name} ({item.users.department})
                  </p>
                )}
              </div>
              <button
                onClick={() => handleDelete(item.id)}
                className="text-xs px-2.5 py-1.5 rounded-lg border hover:bg-red-50 transition-colors shrink-0"
                style={{ color: '#DC2626', borderColor: '#FCA5A5' }}
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* ─── LOST REPORTS ───────────────────────────────────────────── */
function LostReportsTab({ navigate }) {
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('all')
  const [deleteError, setDeleteError] = useState('')

  useEffect(() => { loadReports() }, [statusFilter])

  async function loadReports() {
    setLoading(true)
    let q = supabase
      .from('lost_reports')
      .select('*, users!user_id(name, email, department)')
      .order('created_at', { ascending: false })

    if (statusFilter !== 'all') q = q.eq('status', statusFilter)

    const { data, error } = await q
    if (error) console.error('AdminPanel lost_reports error:', error)
    setReports(data || [])
    setLoading(false)
  }

  async function handleDelete(id) {
    setDeleteError('')
    const { error } = await supabase.from('lost_reports').delete().eq('id', id)
    if (error) {
      setDeleteError('Delete failed — ' + error.message)
    } else {
      setReports(prev => prev.filter(r => r.id !== id))
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2 items-center flex-wrap">
        <label className="text-xs font-medium" style={{ color: '#6B7280' }}>Status:</label>
        {['all', 'open', 'resolved'].map(s => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className="text-xs px-3 py-1.5 rounded-full border transition-all"
            style={statusFilter === s
              ? { backgroundColor: '#1565A7', color: '#fff', borderColor: '#1565A7' }
              : { backgroundColor: '#fff', color: '#374151', borderColor: '#DCE8F7' }}
          >
            {s === 'all' ? 'All' : s}
          </button>
        ))}
      </div>

      {deleteError && (
        <div className="rounded-xl px-4 py-2.5 text-xs" style={{ backgroundColor: '#FEF2F2', border: '1px solid #FCA5A5', color: '#DC2626' }}>
          {deleteError}
        </div>
      )}

      {loading ? <Spinner /> : reports.length === 0 ? (
        <p className="text-sm text-center py-8" style={{ color: '#9CA3AF' }}>No lost reports.</p>
      ) : (
        <div className="space-y-2">
          {reports.map(r => (
            <div
              key={r.id}
              className="bg-white rounded-2xl border p-4 flex items-start justify-between gap-3"
              style={{ borderColor: '#DCE8F7' }}
            >
              <div className="flex-1 min-w-0 cursor-pointer" onClick={() => navigate(`/item/${r.id}`)}>
                <div className="flex flex-wrap gap-1.5 mb-1">
                  <StatusChip status={r.status} />
                  <span className="text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: '#F4F7FB', color: '#374151' }}>
                    {r.category}
                  </span>
                </div>
                <p className="font-semibold text-sm" style={{ color: '#1A2C45' }}>{r.title}</p>
                <p className="text-xs mt-0.5" style={{ color: '#9CA3AF' }}>
                  📍 {r.last_seen_location || r.location} · {new Date(r.created_at).toLocaleDateString('en-IN')}
                </p>
                {r.users && (
                  <p className="text-xs mt-0.5" style={{ color: '#6B7280' }}>
                    Reporter: {r.users.name} ({r.users.department})
                  </p>
                )}
              </div>
              <button
                onClick={() => handleDelete(r.id)}
                className="text-xs px-2.5 py-1.5 rounded-lg border hover:bg-red-50 transition-colors shrink-0"
                style={{ color: '#DC2626', borderColor: '#FCA5A5' }}
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* ─── INTERESTS (was Claims) ─────────────────────────────────── */
function InterestsTab() {
  const [interests, setInterests] = useState([])
  const [loading, setLoading] = useState(true)
  const [updateError, setUpdateError] = useState('')

  useEffect(() => { loadInterests() }, [])

  async function loadInterests() {
    setLoading(true)
    const { data, error } = await supabase
      .from('interests')
      .select(`
        *,
        found_items (title, category, location, status),
        users!student_id (name, email, department)
      `)
      .order('created_at', { ascending: false })

    if (error) console.error('AdminPanel interests error:', error)
    setInterests(data || [])
    setLoading(false)
  }

  async function updateStatus(id, status) {
    setUpdateError('')
    const { error } = await supabase
      .from('interests')
      .update({ status })
      .eq('id', id)

    if (error) {
      setUpdateError('Update failed — ' + error.message)
    } else {
      setInterests(prev => prev.map(i => i.id === id ? { ...i, status } : i))
    }
  }

  return (
    <div className="space-y-2">
      {updateError && (
        <div className="rounded-xl px-4 py-2.5 text-xs" style={{ backgroundColor: '#FEF2F2', border: '1px solid #FCA5A5', color: '#DC2626' }}>
          {updateError}
        </div>
      )}
      {loading ? <Spinner /> : interests.length === 0 ? (
        <p className="text-sm text-center py-8" style={{ color: '#9CA3AF' }}>No interests submitted yet.</p>
      ) : interests.map(item => (
        <div
          key={item.id}
          className="bg-white rounded-2xl border p-4 space-y-2"
          style={{ borderColor: '#DCE8F7' }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-sm" style={{ color: '#1A2C45' }}>
                {item.found_items?.title ?? 'Unknown item'}
              </p>
              <p className="text-xs mt-0.5" style={{ color: '#6B7280' }}>
                {item.found_items?.category} · {item.found_items?.location}
              </p>
            </div>
            <StatusChip status={item.status || 'pending'} />
          </div>
          {item.users && (
            <p className="text-xs" style={{ color: '#6B7280' }}>
              Student: {item.users.name} · {item.users.email} · {item.users.department}
            </p>
          )}
          {item.proof_notes && (
            <p className="text-xs p-2 rounded-lg" style={{ backgroundColor: '#F4F7FB', color: '#374151' }}>
              Proof: {item.proof_notes}
            </p>
          )}
          <div className="flex gap-2 pt-1">
            <button
              onClick={() => updateStatus(item.id, 'approved')}
              disabled={item.status === 'approved'}
              className="text-xs px-3 py-1.5 rounded-lg font-medium transition-all disabled:opacity-40"
              style={{ backgroundColor: '#ECFDF5', color: '#059669' }}
            >
              Approve
            </button>
            <button
              onClick={() => updateStatus(item.id, 'rejected')}
              disabled={item.status === 'rejected'}
              className="text-xs px-3 py-1.5 rounded-lg font-medium transition-all disabled:opacity-40"
              style={{ backgroundColor: '#FEF2F2', color: '#DC2626' }}
            >
              Reject
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}

/* ─── USERS ──────────────────────────────────────────────────── */
function UsersTab() {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  useEffect(() => { loadUsers() }, [])

  async function loadUsers() {
    setLoading(true)
    const { data, error } = await supabase
      .from('users')
      .select('id, name, email, department, role, created_at')
      .order('created_at', { ascending: false })

    if (error) console.error('AdminPanel users error:', error)
    setUsers(data || [])
    setLoading(false)
  }

  const filtered = users.filter(u =>
    !search ||
    u.name?.toLowerCase().includes(search.toLowerCase()) ||
    u.email?.toLowerCase().includes(search.toLowerCase()) ||
    u.department?.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="space-y-3">
      <input
        type="search"
        placeholder="Search by name, email or department…"
        value={search}
        onChange={e => setSearch(e.target.value)}
        className="w-full text-sm px-4 py-2.5 rounded-xl border outline-none"
        style={{ borderColor: '#DCE8F7', backgroundColor: '#fff', color: '#1A2C45' }}
      />
      {loading ? <Spinner /> : filtered.length === 0 ? (
        <p className="text-sm text-center py-8" style={{ color: '#9CA3AF' }}>No users found.</p>
      ) : (
        <div className="space-y-1.5">
          {filtered.map(u => (
            <div
              key={u.id}
              className="bg-white rounded-xl border p-3 flex items-center justify-between gap-3"
              style={{ borderColor: '#DCE8F7' }}
            >
              <div>
                <p className="text-sm font-medium" style={{ color: '#1A2C45' }}>{u.name}</p>
                <p className="text-xs" style={{ color: '#9CA3AF' }}>{u.email} · {u.department}</p>
              </div>
              <span className="text-xs px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor: u.role === 'admin' ? '#EAF4FF' : u.role === 'security' ? '#FFFBEB' : '#F4F7FB',
                  color: u.role === 'admin' ? '#1565A7' : u.role === 'security' ? '#D97706' : '#6B7280',
                }}>
                {u.role || 'student'}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* ─── HELPERS ────────────────────────────────────────────────── */
function StatusChip({ status }) {
  const map = {
    active:     { bg: '#ECFDF5', color: '#059669' },
    in_custody: { bg: '#EAF4FF', color: '#1565A7' },
    claimed:    { bg: '#FFFBEB', color: '#D97706' },
    closed:     { bg: '#F3F4F6', color: '#6B7280' },
    escalated:  { bg: '#FEF2F2', color: '#DC2626' },
    open:       { bg: '#FFF7ED', color: '#C2410C' },
    resolved:   { bg: '#ECFDF5', color: '#059669' },
    pending:    { bg: '#FFFBEB', color: '#D97706' },
    approved:   { bg: '#ECFDF5', color: '#059669' },
    rejected:   { bg: '#FEF2F2', color: '#DC2626' },
  }
  const s = map[status] || { bg: '#F4F7FB', color: '#6B7280' }
  return (
    <span className="text-xs px-2.5 py-0.5 rounded-full font-medium"
      style={{ backgroundColor: s.bg, color: s.color }}>
      {status?.replace('_', ' ') || 'unknown'}
    </span>
  )
}

function Spinner() {
  return (
    <div className="flex justify-center py-10">
      <div className="w-5 h-5 border-2 rounded-full animate-spin"
        style={{ borderColor: '#DCE8F7', borderTopColor: '#1565A7' }} />
    </div>
  )
}