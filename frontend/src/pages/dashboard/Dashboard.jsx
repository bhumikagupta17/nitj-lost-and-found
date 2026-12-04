import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'

export default function Dashboard() {
  const navigate = useNavigate()
  const { user, profile, loading: authLoading } = useAuth()

  const [lostItems, setLostItems]   = useState([])
  const [foundItems, setFoundItems] = useState([])
  const [loading, setLoading]       = useState(true)
  const [tab, setTab]               = useState('found')

  useEffect(() => {
    if (!authLoading && user) fetchData()
  }, [user, authLoading])

  async function fetchData() {
    setLoading(true)

    // ✅ FIXED: was 'lost_items' with 'reported_by' — now correct table + column
    const { data: lostData } = await supabase
      .from('lost_reports')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })

    const { data: foundData } = await supabase
      .from('found_items')
      .select('*')
      .eq('reported_by', user.id)
      .order('created_at', { ascending: false })

    setLostItems(lostData || [])
    setFoundItems(foundData || [])
    setLoading(false)
  }

  function formatDate(dateStr) {
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: 'numeric', month: 'short', year: 'numeric',
    })
  }

  function StatusBadge({ status }) {
    const map = {
      // found_items statuses
      active:     { bg: '#ECFDF5', color: '#059669', label: 'Active' },
      in_custody: { bg: '#EAF4FF', color: '#1565A7', label: '📦 With Security' },
      returned:   { bg: '#F3F4F6', color: '#6B7280', label: '✔ Returned' },
      closed:     { bg: '#F3F4F6', color: '#6B7280', label: '✔ Closed' },
      claimed:    { bg: '#FFFBEB', color: '#D97706', label: '⏳ Pending' },
      escalated:  { bg: '#FEF2F2', color: '#DC2626', label: '🚨 Escalated' },
      // lost_reports statuses — ✅ FIXED: added open + resolved
      open:       { bg: '#FFF7ED', color: '#C2410C', label: '🔍 Open' },
      resolved:   { bg: '#ECFDF5', color: '#059669', label: '✅ Resolved' },
    }
    const s = map[status] || { bg: '#F4F7FB', color: '#6B7280', label: status }
    return (
      <span className="text-xs px-2.5 py-0.5 rounded-full font-medium"
        style={{ backgroundColor: s.bg, color: s.color }}>
        {s.label}
      </span>
    )
  }

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: '#F4F7FB' }}>
        <p className="text-sm" style={{ color: '#9CA3AF' }}>Loading your dashboard...</p>
      </div>
    )
  }

  // ✅ FIXED: was checking status === 'matched' which is never set.
  // Now shows banner if any lost report was resolved (item was found & returned).
  const resolved = lostItems.filter(i => i.status === 'resolved').length

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#F4F7FB' }}>

      {/* Header */}
      <div className="bg-white border-b" style={{ borderColor: '#DCE8F7' }}>
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-4 sm:py-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold" style={{ color: '#1A2C45', fontFamily: "'Lora','Georgia',serif" }}>
                {profile?.name ? `Hi, ${(profile.name ?? '').split(' ')[0]}` : 'My Dashboard'}
              </h1>
              <p className="text-xs mt-0.5" style={{ color: '#9CA3AF' }}>
                {foundItems.length} found · {lostItems.length} lost
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => navigate('/report-found')}
                className="border text-sm px-3 py-2 rounded-xl hover:opacity-70 active:scale-95 transition-all"
                style={{ borderColor: '#DCE8F7', color: '#1976D2' }}
              >
                + Found
              </button>
              <button
                onClick={() => navigate('/report-lost')}
                className="text-white text-sm px-3 py-2 rounded-xl hover:opacity-90 active:scale-95 transition-all font-medium"
                style={{ backgroundColor: '#1565A7' }}
              >
                + Lost
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-5 space-y-4">

        {/* ✅ FIXED: banner now shows when a lost report is resolved, not 'matched' */}
        {resolved > 0 && (
          <div className="rounded-2xl p-4 flex items-start gap-3"
            style={{ backgroundColor: '#EAF4FF', border: '1px solid #93C6F0' }}>
            <span className="text-xl">✅</span>
            <div>
              <p className="text-sm font-semibold" style={{ color: '#1565A7' }}>
                {resolved === 1 ? 'Your item was found!' : `${resolved} of your lost reports were resolved!`}
              </p>
              <p className="text-xs mt-0.5" style={{ color: '#1976D2' }}>
                Visit the Security Desk with your ID card to collect it.
              </p>
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="flex rounded-xl p-1 gap-1" style={{ backgroundColor: '#DCE8F7' }}>
          {[
            { key: 'found', label: '📦 Found Items',  count: foundItems.length },
            { key: 'lost',  label: '🔍 Lost Reports', count: lostItems.length },
          ].map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className="flex-1 py-2 rounded-lg text-sm font-medium transition-all"
              style={tab === t.key
                ? { backgroundColor: '#FFFFFF', color: '#1A2C45', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }
                : { color: '#6B7280' }}
            >
              {t.label}
              {t.count > 0 && (
                <span className="ml-1.5 text-xs px-1.5 py-0.5 rounded-full"
                  style={{ backgroundColor: tab === t.key ? '#EAF4FF' : 'transparent', color: '#1976D2' }}>
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Found Items Tab */}
        {tab === 'found' && (
          <div className="space-y-2">
            {foundItems.length === 0 ? (
              <EmptyState
                icon="🔍"
                text="You haven't posted any found items yet."
                action="Post a found item →"
                onClick={() => navigate('/report-found')}
              />
            ) : foundItems.map(item => (
              <div
                key={item.id}
                onClick={() => navigate(`/item/${item.id}`)}
                className="bg-white rounded-2xl border p-4 flex items-start justify-between gap-3 cursor-pointer hover:shadow-sm active:scale-[0.99] transition-all"
                style={{ borderColor: '#DCE8F7' }}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                    <span className="text-xs px-2.5 py-0.5 rounded-full"
                      style={{ backgroundColor: '#F4F7FB', color: '#374151' }}>
                      {item.category}
                    </span>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="font-semibold text-sm truncate" style={{ color: '#1A2C45' }}>{item.title}</p>
                  <p className="text-xs mt-0.5" style={{ color: '#9CA3AF' }}>📍 {item.location}</p>
                </div>
                <p className="text-xs shrink-0" style={{ color: '#9CA3AF' }}>{formatDate(item.created_at)}</p>
              </div>
            ))}
          </div>
        )}

        {/* Lost Reports Tab */}
        {tab === 'lost' && (
          <div className="space-y-2">
            {lostItems.length === 0 ? (
              <EmptyState
                icon="📋"
                text="You haven't reported any lost items yet."
                action="Report something lost →"
                onClick={() => navigate('/report-lost')}
              />
            ) : lostItems.map(item => (
              <div
                key={item.id}
                onClick={() => navigate(`/item/${item.id}`)}
                className="bg-white rounded-2xl border p-4 flex items-start justify-between gap-3 cursor-pointer hover:shadow-sm active:scale-[0.99] transition-all"
                style={{
                  borderColor: item.status === 'resolved' ? '#93C6F0' : '#DCE8F7',
                  boxShadow: item.status === 'resolved' ? '0 1px 4px rgba(21,101,167,0.10)' : 'none',
                }}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                    <span className="text-xs px-2.5 py-0.5 rounded-full"
                      style={{ backgroundColor: '#F4F7FB', color: '#374151' }}>
                      {item.category}
                    </span>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="font-semibold text-sm truncate" style={{ color: '#1A2C45' }}>{item.title}</p>
                  {/* ✅ FIXED: was location_last_seen — correct column is last_seen_location */}
                  <p className="text-xs mt-0.5" style={{ color: '#9CA3AF' }}>
                    📍 {item.last_seen_location || item.location || 'Unknown location'}
                  </p>
                  {item.status === 'resolved' && (
                    <p className="text-xs mt-2 font-medium" style={{ color: '#1565A7' }}>
                      → Collect from Security Desk with your ID card
                    </p>
                  )}
                </div>
                <p className="text-xs shrink-0" style={{ color: '#9CA3AF' }}>{formatDate(item.created_at)}</p>
              </div>
            ))}
          </div>
        )}

      </div>
    </div>
  )
}

function EmptyState({ icon, text, action, onClick }) {
  return (
    <div className="rounded-2xl p-8 text-center border border-dashed"
      style={{ backgroundColor: '#FFFFFF', borderColor: '#DCE8F7' }}>
      <p className="text-3xl mb-2">{icon}</p>
      <p className="text-sm" style={{ color: '#6B7280' }}>{text}</p>
      <button onClick={onClick}
        className="mt-3 text-sm hover:underline active:opacity-70"
        style={{ color: '#1976D2' }}>
        {action}
      </button>
    </div>
  )
}