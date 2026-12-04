import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'

export default function ItemDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()

  const [item, setItem]       = useState(null)
  const [error, setError]     = useState(null)
  const [loading, setLoading] = useState(true)

  // Interest / flag state
  const [interested, setInterested]       = useState(false)
  const [interestLoading, setInterestLoading] = useState(false)
  const [proofNotes, setProofNotes]       = useState('')
  const [showProofBox, setShowProofBox]   = useState(false)
  const [flagged, setFlagged]             = useState(false)

  useEffect(() => { loadItem() }, [id])

  async function loadItem() {
    setLoading(true)
    setError(null)

    // ✅ FIXED: previously only queried found_items, so clicking a lost report
    // from Home returned "Item not found". Now tries found_items first, then
    // falls back to lost_reports, and tags the item with _type so we can render
    // the correct UI for each.

    const { data: foundData } = await supabase
      .from('found_items')
      .select('id, title, category, description, location, status, created_at, image_url')
      .eq('id', id)
      .single()

    if (foundData) {
      setItem({ ...foundData, _type: 'found' })
    } else {
      const { data: lostData } = await supabase
        .from('lost_reports')
        .select('id, title, category, description, last_seen_location, status, created_at, user_id')
        .eq('id', id)
        .single()

      if (lostData) {
        // normalise location field so the rest of the UI can use item.location
        setItem({ ...lostData, _type: 'lost', location: lostData.last_seen_location })
      } else {
        setError('Item not found.')
      }
    }

    setLoading(false)
  }

  // Check if the current user already marked interest (found items only)
  useEffect(() => {
    if (item?._type === 'found' && user) checkInterest()
  }, [item, user])

  async function checkInterest() {
    const { data } = await supabase
      .from('interests')
      .select('id')
      .eq('item_id', id)
      .eq('student_id', user.id)
      .maybeSingle()
    setInterested(!!data)
  }

  async function handleInterest() {
    if (!user) { navigate('/login'); return }
    if (interested) return

    setInterestLoading(true)
    const { error } = await supabase.from('interests').insert({
      item_id: id,
      student_id: user.id,
      proof_notes: proofNotes.trim() || null,
      status: 'pending',
    })
    if (!error) {
      setInterested(true)
      setShowProofBox(false)
    }
    setInterestLoading(false)
  }

  async function handleFlag() {
    if (!user) { navigate('/login'); return }
    const { error } = await supabase.from('flags').insert({
      item_id: id,
      reported_by: user.id,
    })
    if (!error) setFlagged(true)
  }

  function StatusBadge({ status, type }) {
    const map = {
      // found_items
      active:     { bg: '#ECFDF5', color: '#059669', label: '✅ Active' },
      in_custody: { bg: '#EAF4FF', color: '#1565A7', label: '📦 With Security' },
      claimed:    { bg: '#FFFBEB', color: '#D97706', label: '⏳ Pending Claim' },
      closed:     { bg: '#F3F4F6', color: '#6B7280', label: '✔ Closed' },
      returned:   { bg: '#F3F4F6', color: '#6B7280', label: '✔ Returned' },
      escalated:  { bg: '#FEF2F2', color: '#DC2626', label: '🚨 Escalated' },
      // lost_reports
      open:       { bg: '#FFF7ED', color: '#C2410C', label: '🔍 Open' },
      resolved:   { bg: '#ECFDF5', color: '#059669', label: '✅ Resolved' },
    }
    const s = map[status] || { bg: '#F4F7FB', color: '#6B7280', label: status }
    return (
      <span className="text-xs px-3 py-1 rounded-full font-medium"
        style={{ backgroundColor: s.bg, color: s.color }}>
        {s.label}
      </span>
    )
  }

  /* ── Loading / error states ───────────────────────────────── */
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: '#F4F7FB' }}>
        <div className="w-6 h-6 border-2 rounded-full animate-spin"
          style={{ borderColor: '#DCE8F7', borderTopColor: '#1565A7' }} />
      </div>
    )
  }

  if (error || !item) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4" style={{ backgroundColor: '#F4F7FB' }}>
        <p className="text-5xl">🔍</p>
        <p className="text-sm font-medium" style={{ color: '#6B7280' }}>{error || 'Item not found.'}</p>
        <button
          onClick={() => navigate(-1)}
          className="text-sm px-4 py-2 rounded-xl"
          style={{ backgroundColor: '#1565A7', color: '#fff' }}
        >
          Go back
        </button>
      </div>
    )
  }

  const isOwnLostReport = item._type === 'lost' && user?.id === item.user_id

  /* ── Main render ──────────────────────────────────────────── */
  return (
    <div className="min-h-screen" style={{ backgroundColor: '#F4F7FB' }}>
      {/* Back button */}
      <div className="bg-white border-b" style={{ borderColor: '#DCE8F7' }}>
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-3">
          <button onClick={() => navigate(-1)}
            className="text-sm hover:opacity-70 transition-opacity"
            style={{ color: '#1976D2' }}>
            ← Back
          </button>
          {/* Type pill */}
          <span className="text-xs px-2.5 py-0.5 rounded-full font-medium"
            style={item._type === 'found'
              ? { backgroundColor: '#ECFDF5', color: '#059669' }
              : { backgroundColor: '#FFF7ED', color: '#C2410C' }}>
            {item._type === 'found' ? '📦 Found Item' : '🔍 Lost Report'}
          </span>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-5 space-y-4">

        {/* Image (found items only) */}
        {item._type === 'found' && item.image_url && (
          <div className="rounded-2xl overflow-hidden border" style={{ borderColor: '#DCE8F7' }}>
            <img src={item.image_url} alt={item.title}
              className="w-full object-cover max-h-64" />
          </div>
        )}

        {/* Main card */}
        <div className="bg-white rounded-2xl border p-5 space-y-3" style={{ borderColor: '#DCE8F7' }}>
          <div className="flex items-start justify-between gap-3">
            <h1 className="text-lg font-bold" style={{ color: '#1A2C45', fontFamily: "'Lora','Georgia',serif" }}>
              {item.title}
            </h1>
            <StatusBadge status={item.status} type={item._type} />
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-full" style={{ backgroundColor: '#F4F7FB', color: '#374151' }}>
              {item.category}
            </span>
          </div>

          {item.description && (
            <p className="text-sm leading-relaxed" style={{ color: '#374151' }}>{item.description}</p>
          )}

          <div className="pt-1 space-y-1">
            <p className="text-sm" style={{ color: '#6B7280' }}>
              📍 {item._type === 'lost'
                ? (item.last_seen_location || item.location || 'Unknown location')
                : (item.location || 'Unknown location')}
            </p>
            <p className="text-sm" style={{ color: '#6B7280' }}>
              🗓 {new Date(item.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </div>

          {/* Resolved banner for lost reports */}
          {item._type === 'lost' && item.status === 'resolved' && (
            <div className="mt-3 rounded-xl p-3" style={{ backgroundColor: '#EAF4FF', border: '1px solid #93C6F0' }}>
              <p className="text-sm font-semibold" style={{ color: '#1565A7' }}>✅ This item was found!</p>
              <p className="text-xs mt-0.5" style={{ color: '#1976D2' }}>
                Visit the Security Desk with your ID card to collect it.
              </p>
            </div>
          )}
        </div>

        {/* ── Actions — only for found items (and not user's own lost report) ── */}
        {item._type === 'found' && (
          <div className="space-y-3">
            {/* Interest button */}
            {!isOwnLostReport && (
              <div className="bg-white rounded-2xl border p-4 space-y-3" style={{ borderColor: '#DCE8F7' }}>
                <p className="text-sm font-semibold" style={{ color: '#1A2C45' }}>Is this yours?</p>

                {interested ? (
                  <div className="rounded-xl p-3 text-sm font-medium"
                    style={{ backgroundColor: '#ECFDF5', color: '#059669' }}>
                    ✅ You've expressed interest — Security will verify and contact you.
                  </div>
                ) : (
                  <>
                    {showProofBox && (
                      <textarea
                        rows={3}
                        placeholder="Describe something unique about this item to prove ownership (e.g. sticker on back, name tag, serial number)…"
                        value={proofNotes}
                        onChange={e => setProofNotes(e.target.value)}
                        className="w-full text-sm px-3 py-2.5 rounded-xl border outline-none resize-none"
                        style={{ borderColor: '#DCE8F7', color: '#1A2C45' }}
                      />
                    )}
                    <div className="flex gap-2">
                      {!showProofBox && (
                        <button
                          onClick={() => setShowProofBox(true)}
                          className="flex-1 text-sm py-2.5 rounded-xl border transition-all"
                          style={{ borderColor: '#DCE8F7', color: '#1976D2' }}
                        >
                          Add proof (optional)
                        </button>
                      )}
                      <button
                        onClick={handleInterest}
                        disabled={interestLoading}
                        className="flex-1 text-sm py-2.5 rounded-xl font-medium text-white transition-all disabled:opacity-60"
                        style={{ backgroundColor: '#1565A7' }}
                      >
                        {interestLoading ? 'Submitting…' : '🙋 This is mine'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Flag button */}
            <button
              onClick={handleFlag}
              disabled={flagged}
              className="w-full text-sm py-2.5 rounded-xl border transition-all disabled:opacity-50"
              style={{ borderColor: '#DCE8F7', color: flagged ? '#9CA3AF' : '#6B7280' }}
            >
              {flagged ? '🚩 Reported' : '🚩 Report a problem with this item'}
            </button>
          </div>
        )}

        {/* ── Info for own lost report ── */}
        {isOwnLostReport && (
          <div className="bg-white rounded-2xl border p-4" style={{ borderColor: '#DCE8F7' }}>
            <p className="text-sm" style={{ color: '#6B7280' }}>
              This is your lost report. We'll notify you if a matching item is found.
            </p>
          </div>
        )}

      </div>
    </div>
  )
}