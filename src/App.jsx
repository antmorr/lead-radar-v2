import { useState, useCallback } from 'react'

// ── Tokens ────────────────────────────────────────────────────────────────
const C = {
  bg:          '#08090C',
  surface:     '#0E1018',
  surfaceHigh: '#141720',
  border:      '#1A1E2A',
  borderHi:    '#252B3B',
  green:       '#00FF94',
  greenDim:    '#00FF9412',
  greenBorder: '#00FF9430',
  blue:        '#3D8EFF',
  blueDim:     '#3D8EFF12',
  blueBorder:  '#3D8EFF30',
  amber:       '#FFB340',
  amberDim:    '#FFB34012',
  text:        '#E2E8F8',
  textSub:     '#5A6480',
  textMuted:   '#2E3448',
  mono:        "'JetBrains Mono', monospace",
  sans:        "'DM Sans', system-ui, sans-serif",
  display:     "'Bebas Neue', sans-serif",
}

// ── Sectors ───────────────────────────────────────────────────────────────
const SECTORS = [
  'Insurance', 'Banking', 'Asset Management',
  'Wealth Management', 'Lending', 'Reinsurance',
]

// ── Queries ───────────────────────────────────────────────────────────────
function buildQueries(dateFrom) {
  const after = dateFrom ? `after:${dateFrom}` : ''
  const sectors = '"insurance" OR "banking" OR "asset management" OR "wealth management" OR "lending" OR "reinsurance"'

  return [
    // ── CFO APPOINTED ──────────────────────────────────────────────────
    {
      signal: 'Appointed',
      role: 'CFO',
      q: `site:cfo.co.za ("appointed" OR "appoints") "CFO" OR "Chief Financial Officer" ${after}`,
      source: 'CFO.co.za',
    },
    {
      signal: 'Appointed',
      role: 'CFO',
      q: `site:moneyweb.co.za ("appointed" OR "appoints") "CFO" OR "Chief Financial Officer" (${sectors}) ${after}`,
      source: 'Moneyweb',
    },
    {
      signal: 'Appointed',
      role: 'CFO',
      q: `site:businesstech.co.za ("appointed" OR "appoints") "CFO" OR "Chief Financial Officer" (${sectors}) ${after}`,
      source: 'BusinessTech',
    },
    {
      signal: 'Appointed',
      role: 'CFO',
      q: `site:itweb.co.za ("appointed" OR "appoints") "CFO" OR "Chief Financial Officer" (${sectors}) ${after}`,
      source: 'ITWeb',
    },
    {
      signal: 'Appointed',
      role: 'CFO',
      q: `site:jse.co.za "CFO" ("appointed" OR "appoints") (${sectors}) ${after}`,
      source: 'JSE',
    },
    {
      signal: 'Appointed',
      role: 'CFO',
      q: `"appointed" "Chief Financial Officer" "South Africa" (${sectors}) ${after}`,
      source: 'News',
    },

    // ── CFO HIRING ────────────────────────────────────────────────────
    {
      signal: 'Hiring',
      role: 'CFO',
      q: `site:linkedin.com/jobs "CFO" OR "Chief Financial Officer" (${sectors}) "South Africa" ${after}`,
      source: 'LinkedIn',
    },
    {
      signal: 'Hiring',
      role: 'CFO',
      q: `site:indeed.co.za "CFO" OR "Chief Financial Officer" (${sectors}) ${after}`,
      source: 'Indeed',
    },
    {
      signal: 'Hiring',
      role: 'CFO',
      q: `"Chief Financial Officer" "hiring" OR "vacancy" OR "we are looking" (${sectors}) "South Africa" ${after}`,
      source: 'News',
    },

    // ── DATA MIGRATION HIRING ─────────────────────────────────────────
    {
      signal: 'Hiring',
      role: 'Data Migration',
      q: `site:linkedin.com/jobs "data migration" (${sectors}) "South Africa" ${after}`,
      source: 'LinkedIn',
    },
    {
      signal: 'Hiring',
      role: 'Data Migration',
      q: `site:indeed.co.za "data migration" (${sectors}) ${after}`,
      source: 'Indeed',
    },
    {
      signal: 'Hiring',
      role: 'Data Migration',
      q: `"data migration" ("hiring" OR "vacancy" OR "seeking") (${sectors}) "South Africa" ${after}`,
      source: 'News',
    },
  ]
}

// ── Helpers ───────────────────────────────────────────────────────────────
function fmtDate(d) {
  try {
    const p = new Date(d)
    if (isNaN(p)) return '—'
    return p.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' })
  } catch { return '—' }
}

function nDaysAgo(n) {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d.toISOString().split('T')[0]
}

function today() { return new Date().toISOString().split('T')[0] }

function exportCSV(rows) {
  const headers = ['Person', 'Company', 'Signal', 'Role', 'Sector', 'Source', 'Date', 'URL', 'Snippet']
  const lines = [
    headers.join(','),
    ...rows.map(r => [
      `"${r.person || ''}"`, `"${r.company || ''}"`, r.signal, r.role,
      `"${r.sector || ''}"`, r.source, fmtDate(r.date), r.url,
      `"${(r.snippet || '').replace(/"/g, '""')}"`
    ].join(','))
  ]
  const blob = new Blob([lines.join('\n')], { type: 'text/csv' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `lead-radar-${today()}.csv`
  a.click()
}

// ── UI primitives ─────────────────────────────────────────────────────────
function Tag({ children, color = C.textSub }) {
  return (
    <span style={{
      fontSize: 10, fontWeight: 600, letterSpacing: '0.07em',
      textTransform: 'uppercase', padding: '2px 8px', borderRadius: 4,
      background: color + '18', color, border: `1px solid ${color}30`,
      fontFamily: C.sans, whiteSpace: 'nowrap',
    }}>{children}</span>
  )
}

function SignalTag({ signal, role }) {
  const isAppointed = signal === 'Appointed'
  const isCFO = role === 'CFO'
  const color = isAppointed ? C.green : C.blue
  const label = isAppointed ? `Appointed · ${role}` : `Hiring · ${role}`
  return <Tag color={color}>{label}</Tag>
}

function SourceTag({ source }) {
  const colors = {
    'CFO.co.za': C.green, 'Moneyweb': C.amber, 'BusinessTech': C.amber,
    'ITWeb': C.blue, 'JSE': C.green, 'LinkedIn': C.blue,
    'Indeed': C.blue, 'News': C.textSub,
  }
  return <Tag color={colors[source] || C.textSub}>{source}</Tag>
}

function Btn({ children, onClick, disabled, variant = 'ghost', style = {} }) {
  const base = {
    fontFamily: C.sans, fontSize: 13, fontWeight: 500, cursor: disabled ? 'not-allowed' : 'pointer',
    border: 'none', borderRadius: 8, padding: '8px 18px', transition: 'all 0.15s', ...style,
  }
  const variants = {
    primary: { background: C.green, color: '#000' },
    ghost: { background: C.surfaceHigh, color: C.textSub, border: `1px solid ${C.border}` },
    outline: { background: 'transparent', color: C.textSub, border: `1px solid ${C.border}` },
  }
  return (
    <button onClick={onClick} disabled={disabled}
      style={{ ...base, ...variants[variant], opacity: disabled ? 0.5 : 1 }}>
      {children}
    </button>
  )
}

function DateInput({ label, value, onChange }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <span style={{ fontSize: 11, color: C.textSub, fontFamily: C.sans }}>{label}</span>
      <input type="date" value={value} onChange={e => onChange(e.target.value)} style={{
        padding: '6px 10px', borderRadius: 7, fontSize: 12, background: C.surfaceHigh,
        border: `1px solid ${C.border}`, color: C.text, outline: 'none',
        fontFamily: C.mono, colorScheme: 'dark', cursor: 'pointer',
      }} />
    </div>
  )
}

// ── Main App ──────────────────────────────────────────────────────────────
export default function App() {
  const [dateFrom, setDateFrom] = useState(nDaysAgo(90))
  const [dateTo, setDateTo]     = useState(today())
  const [results, setResults]   = useState([])
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState(null)
  const [hasRun, setHasRun]     = useState(false)
  const [lastRun, setLastRun]   = useState(null)
  const [expanded, setExpanded] = useState(null)
  const [filterSignal, setFilterSignal] = useState('all')
  const [filterRole, setFilterRole]     = useState('all')
  const [filterSource, setFilterSource] = useState('all')
  const [progress, setProgress] = useState({ done: 0, total: 0 })

  const handleRun = useCallback(async () => {
    if (loading) return
    setLoading(true)
    setError(null)
    setResults([])
    setExpanded(null)

    const queries = buildQueries(dateFrom)
    setProgress({ done: 0, total: queries.length })

    try {
      const res = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ queries, dateFrom, dateTo }),
      })
      if (!res.ok) {
        const e = await res.json().catch(() => ({}))
        throw new Error(e.error || `Server error ${res.status}`)
      }
      const data = await res.json()
      setResults(data.leads || [])
      setHasRun(true)
      setLastRun(new Date())
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [loading, dateFrom, dateTo])

  // Filtered results
  const filtered = results
    .filter(r => filterSignal === 'all' || r.signal === filterSignal)
    .filter(r => filterRole === 'all'   || r.role === filterRole)
    .filter(r => filterSource === 'all' || r.source === filterSource)

  const appointed = results.filter(r => r.signal === 'Appointed').length
  const hiring    = results.filter(r => r.signal === 'Hiring').length
  const sources   = [...new Set(results.map(r => r.source))]
  const roles     = [...new Set(results.map(r => r.role))]

  return (
    <div style={{ minHeight: '100vh', background: C.bg, color: C.text, fontFamily: C.sans }}>

      {/* ── Header ── */}
      <header style={{
        borderBottom: `1px solid ${C.border}`, padding: '0 32px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        height: 60, position: 'sticky', top: 0, background: C.bg, zIndex: 100,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{
            width: 32, height: 32, borderRadius: 8, background: C.green,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 16, fontWeight: 900, color: '#000',
          }}>◈</div>
          <div>
            <div style={{ fontFamily: C.display, fontSize: 22, letterSpacing: '0.06em', lineHeight: 1, color: C.text }}>LEAD RADAR</div>
            <div style={{ fontSize: 10, color: C.textSub, letterSpacing: '0.08em', textTransform: 'uppercase', marginTop: 1 }}>South Africa · Financial Services</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {lastRun && (
            <span style={{ fontSize: 11, color: C.textSub, fontFamily: C.mono }}>
              Last run {lastRun.toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
          {hasRun && results.length > 0 && (
            <Btn onClick={() => exportCSV(filtered)} variant="ghost">Export CSV</Btn>
          )}
          <Btn onClick={handleRun} disabled={loading} variant="primary" style={{ minWidth: 110 }}>
            {loading ? `Scanning…` : 'Run scan →'}
          </Btn>
        </div>
      </header>

      <main style={{ maxWidth: 1200, margin: '0 auto', padding: '32px 32px 80px' }}>

        {/* ── Controls ── */}
        <div style={{
          background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12,
          padding: '18px 24px', marginBottom: 28,
          display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap',
        }}>
          <div style={{ fontSize: 11, color: C.textSub, textTransform: 'uppercase', letterSpacing: '0.08em', marginRight: 4 }}>Date range</div>

          {/* Quick presets */}
          {[{ label: '30d', days: 30 }, { label: '60d', days: 60 }, { label: '90d', days: 90 }].map(p => {
            const isActive = dateFrom === nDaysAgo(p.days) && dateTo === today()
            return (
              <button key={p.days} onClick={() => { setDateFrom(nDaysAgo(p.days)); setDateTo(today()) }} style={{
                padding: '5px 12px', borderRadius: 6, fontSize: 12, cursor: 'pointer',
                fontFamily: C.sans, fontWeight: 500, transition: 'all 0.12s',
                background: isActive ? C.greenDim : 'transparent',
                border: `1px solid ${isActive ? C.greenBorder : C.border}`,
                color: isActive ? C.green : C.textSub,
              }}>{p.label}</button>
            )
          })}

          <div style={{ width: 1, height: 20, background: C.border }} />

          <DateInput label="From" value={dateFrom} onChange={setDateFrom} />
          <DateInput label="To" value={dateTo} onChange={setDateTo} />

          <div style={{ marginLeft: 'auto', fontSize: 11, color: C.textMuted, fontFamily: C.mono }}>
            {buildQueries(dateFrom).length} queries · SA only
          </div>
        </div>

        {/* ── Stats ── */}
        {hasRun && !loading && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 24 }}>
            {[
              { label: 'Total leads', val: results.length, color: C.text },
              { label: 'Appointed', val: appointed, color: C.green },
              { label: 'Hiring', val: hiring, color: C.blue },
              { label: 'Sources', val: sources.length, color: C.amber },
            ].map(s => (
              <div key={s.label} style={{
                background: C.surface, border: `1px solid ${C.border}`,
                borderRadius: 10, padding: '14px 18px',
              }}>
                <div style={{ fontSize: 11, color: C.textSub, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 8 }}>{s.label}</div>
                <div style={{ fontSize: 32, fontFamily: C.display, letterSpacing: '0.04em', color: s.color, lineHeight: 1 }}>{s.val}</div>
              </div>
            ))}
          </div>
        )}

        {/* ── Loading ── */}
        {loading && (
          <div style={{ padding: '80px 0', textAlign: 'center' }}>
            <div style={{
              fontSize: 40, color: C.green, marginBottom: 20,
              animation: 'pulse 1.5s ease-in-out infinite',
            }}>◈</div>
            <style>{`@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.3} }`}</style>
            <div style={{ fontSize: 14, color: C.textSub, marginBottom: 6 }}>
              Scanning {buildQueries(dateFrom).length} queries across JSE, CFO.co.za, Moneyweb, BusinessTech, ITWeb, LinkedIn, Indeed…
            </div>
            <div style={{ fontSize: 12, color: C.textMuted }}>Enriching results with Claude · This takes about 15–20 seconds</div>
          </div>
        )}

        {/* ── Error ── */}
        {error && !loading && (
          <div style={{
            padding: '20px 24px', background: '#FF4D4D12', border: '1px solid #FF4D4D30',
            borderRadius: 10, marginBottom: 20,
          }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#FF4D4D', marginBottom: 4 }}>Scan error</div>
            <div style={{ fontSize: 12, color: C.textSub }}>{error}</div>
          </div>
        )}

        {/* ── Empty state ── */}
        {!loading && !hasRun && (
          <div style={{ padding: '100px 0', textAlign: 'center' }}>
            <div style={{ fontSize: 48, color: C.textMuted, marginBottom: 20, fontFamily: C.display, letterSpacing: '0.1em' }}>READY</div>
            <div style={{ fontSize: 14, color: C.textSub, marginBottom: 6 }}>Set your date range and hit Run scan</div>
            <div style={{ fontSize: 12, color: C.textMuted }}>Searches JSE · CFO.co.za · Moneyweb · BusinessTech · ITWeb · LinkedIn · Indeed</div>
          </div>
        )}

        {/* ── No results ── */}
        {!loading && hasRun && results.length === 0 && !error && (
          <div style={{ padding: '80px 0', textAlign: 'center' }}>
            <div style={{ fontSize: 14, color: C.textSub, marginBottom: 6 }}>No results found for this date range</div>
            <div style={{ fontSize: 12, color: C.textMuted }}>Try widening to 90 days or check that your SerpAPI key is active</div>
          </div>
        )}

        {/* ── Results ── */}
        {!loading && hasRun && results.length > 0 && (
          <>
            {/* Filters */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 11, color: C.textSub }}>Signal:</span>
              {['all', 'Appointed', 'Hiring'].map(v => (
                <button key={v} onClick={() => setFilterSignal(v)} style={{
                  padding: '4px 12px', borderRadius: 20, fontSize: 12, cursor: 'pointer',
                  fontFamily: C.sans, transition: 'all 0.12s',
                  background: filterSignal === v ? C.greenDim : 'transparent',
                  border: `1px solid ${filterSignal === v ? C.greenBorder : C.border}`,
                  color: filterSignal === v ? C.green : C.textSub,
                }}>{v === 'all' ? 'All' : v}</button>
              ))}

              <span style={{ fontSize: 11, color: C.textSub, marginLeft: 8 }}>Role:</span>
              {['all', ...roles].map(v => (
                <button key={v} onClick={() => setFilterRole(v)} style={{
                  padding: '4px 12px', borderRadius: 20, fontSize: 12, cursor: 'pointer',
                  fontFamily: C.sans, transition: 'all 0.12s',
                  background: filterRole === v ? C.blueDim : 'transparent',
                  border: `1px solid ${filterRole === v ? C.blueBorder : C.border}`,
                  color: filterRole === v ? C.blue : C.textSub,
                }}>{v === 'all' ? 'All' : v}</button>
              ))}

              <span style={{ fontSize: 11, color: C.textSub, marginLeft: 8 }}>Source:</span>
              {['all', ...sources].map(v => (
                <button key={v} onClick={() => setFilterSource(v)} style={{
                  padding: '4px 12px', borderRadius: 20, fontSize: 12, cursor: 'pointer',
                  fontFamily: C.sans, transition: 'all 0.12s',
                  background: filterSource === v ? C.amberDim : 'transparent',
                  border: `1px solid ${filterSource === v ? C.amber + '40' : C.border}`,
                  color: filterSource === v ? C.amber : C.textSub,
                }}>{v === 'all' ? 'All' : v}</button>
              ))}

              <span style={{ marginLeft: 'auto', fontSize: 11, color: C.textMuted }}>
                {filtered.length} results
              </span>
            </div>

            {/* Table */}
            <div style={{ border: `1px solid ${C.border}`, borderRadius: 12, overflow: 'hidden' }}>
              {/* Header */}
              <div style={{
                display: 'grid', gridTemplateColumns: '2.2fr 1.4fr 1fr 1fr 1fr',
                padding: '10px 20px', background: C.surface,
                borderBottom: `1px solid ${C.border}`,
                fontSize: 10, color: C.textSub, textTransform: 'uppercase',
                letterSpacing: '0.08em', fontWeight: 600, gap: 12,
              }}>
                <span>Person / Company</span>
                <span>Signal</span>
                <span>Source</span>
                <span>Date</span>
                <span>Sector</span>
              </div>

              {filtered.map((r, i) => (
                <div key={i}>
                  <div
                    onClick={() => setExpanded(expanded === i ? null : i)}
                    style={{
                      display: 'grid', gridTemplateColumns: '2.2fr 1.4fr 1fr 1fr 1fr',
                      padding: '13px 20px', borderBottom: `1px solid ${C.border}`,
                      cursor: 'pointer', gap: 12, alignItems: 'center',
                      background: expanded === i ? C.surfaceHigh : 'transparent',
                      transition: 'background 0.1s',
                    }}
                    onMouseEnter={e => { if (expanded !== i) e.currentTarget.style.background = C.surface }}
                    onMouseLeave={e => { if (expanded !== i) e.currentTarget.style.background = 'transparent' }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                        <span style={{ fontSize: 14, fontWeight: 600, color: C.text }}>{r.person || '—'}</span>
                        {r.isNew && (
                          <span style={{
                            fontSize: 9, fontWeight: 700, letterSpacing: '0.06em',
                            padding: '1px 6px', borderRadius: 4,
                            background: C.greenDim, color: C.green, border: `1px solid ${C.greenBorder}`,
                          }}>NEW</span>
                        )}
                      </div>
                      <div style={{ fontSize: 12, color: C.textSub }}>{r.company || '—'}</div>
                    </div>
                    <div><SignalTag signal={r.signal} role={r.role} /></div>
                    <div><SourceTag source={r.source} /></div>
                    <div style={{ fontSize: 12, color: C.textSub, fontFamily: C.mono }}>{fmtDate(r.date)}</div>
                    <div style={{ fontSize: 12, color: C.textSub }}>{r.sector || '—'}</div>
                  </div>

                  {expanded === i && (
                    <div style={{
                      padding: '16px 20px 20px', background: C.surfaceHigh,
                      borderBottom: `1px solid ${C.border}`,
                    }}>
                      <p style={{ fontSize: 13, color: C.textSub, lineHeight: 1.75, marginBottom: 14 }}>{r.snippet || 'No snippet available.'}</p>
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                        <a href={r.url} target="_blank" rel="noreferrer" style={{
                          fontSize: 12, color: C.green, textDecoration: 'none',
                          background: C.greenDim, padding: '6px 14px', borderRadius: 7,
                          border: `1px solid ${C.greenBorder}`, fontWeight: 500,
                        }}>View source →</a>
                        <span style={{
                          fontSize: 11, color: C.textMuted, fontFamily: C.mono,
                          padding: '6px 12px', background: C.surface, borderRadius: 7,
                          border: `1px solid ${C.border}`, maxWidth: 500,
                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        }}>{r.url}</span>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 11, color: C.textMuted }}>
                {filtered.length} leads · {dateFrom} → {dateTo} · South Africa
              </span>
              <button onClick={() => exportCSV(filtered)} style={{
                fontSize: 12, color: C.green, background: 'none', border: 'none',
                cursor: 'pointer', fontFamily: C.sans,
              }}>
                Export {filtered.length} rows to CSV →
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
